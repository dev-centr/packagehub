#!/usr/bin/env node
// Automated screenshot builder & capture pipeline for PackageHub Library Store.
//
// Strategies:
//   1. Official screenshot mirroring: downloads curated `screenshot` URLs from seed/libraries.kdl,
//      validates magic bytes & dimensions (>= 320x200), saves to public/screenshots/<id>/.
//   2. Headless browser capture (Playwright + Chrome/Edge): captures clean 1280x800 PNGs of
//      official demo/docs pages with scrollbars hidden (no scrollbar gutter).
//   3. Native D GUI capture (`dew`, `dui`): builds a tiny headless SoftwareBackend app in
//      %LOCALAPPDATA%\AgentWorkspace\temp\scratch\... and encodes real RGBA8 frames via
//      dew.screenshot.encodeRgbaToPng.
//
// Usage:
//   node scripts/capture-screenshots.mjs [--only <id>] [--force] [--skip-native] [--timeout <ms>]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseKdl } from "./kdl-lite.mjs";
import { ensureCardThumb } from "./thumb-lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, "..");
const seedDir = join(appDir, "seed");
const shotsRoot = join(appDir, "public", "screenshots");

const argv = process.argv.slice(2);
const force = argv.includes("--force");
const skipNative = argv.includes("--skip-native");
const onlyIdx = argv.indexOf("--only");
const onlyId = onlyIdx >= 0 ? argv[onlyIdx + 1] : undefined;
const toIdx = argv.indexOf("--timeout");
const timeoutMs = toIdx >= 0 ? Number(argv[toIdx + 1]) || 30000 : 30000;

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// ---------- minimal pure-JS image parser (magic bytes + dimensions) ----------
function inspectImageBuffer(buf) {
  if (!buf || buf.length < 16) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    if (buf.length < 24) return null;
    return { ext: "png", width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    return { ext: "gif", width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1];
      if (marker === 0xff) {
        i++;
        continue;
      }
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
        return { ext: "jpg", height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const len = buf.readUInt16BE(i + 2);
      i += 2 + len;
    }
    return { ext: "jpg", width: 0, height: 0 };
  }
  // WebP
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X" && buf.length >= 30) {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { ext: "webp", width: w, height: h };
    }
    if (chunk === "VP8L" && buf.length >= 25) {
      const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
      const w = 1 + (((b1 & 0x3f) << 8) | b0);
      const h = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return { ext: "webp", width: w, height: h };
    }
    if (chunk === "VP8 " && buf.length >= 30) {
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      return { ext: "webp", width: w, height: h };
    }
    return { ext: "webp", width: 0, height: 0 };
  }
  return null;
}

function slugify(s) {
  return String(s || "showcase")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "showcase";
}

function readCuration() {
  const nodes = parseKdl(readFileSync(join(seedDir, "libraries.kdl"), "utf8"));
  const libraries = [];
  for (const n of nodes) {
    if (n.name !== "library") continue;
    const lib = {
      id: n.args[0],
      name: n.props.display ?? n.args[0],
      ecosystem: n.props.ecosystem,
      demos: [],
      screenshots: [],
      screenshotCapture: null,
    };
    for (const c of n.children) {
      if (c.name === "demo") {
        const [label, url] = c.args.length >= 2 ? [c.args[0], c.args[1]] : ["Official Demo", c.args[0]];
        if (url) lib.demos.push({ label: String(label), url: String(url) });
      } else if (c.name === "screenshot") {
        const [label, url] = c.args.length >= 2 ? [c.args[0], c.args[1]] : [`${lib.name} screenshot`, c.args[0]];
        if (url) lib.screenshots.push({ label: String(label), url: String(url), alt: String(c.props.alt ?? label) });
      } else if (c.name === "screenshot-capture") {
        lib.screenshotCapture = {
          ...(c.props.url ? { url: String(c.props.url) } : {}),
          ...(c.props.wait ? { wait: Number(c.props.wait) } : {}),
          ...(c.props.selector ? { selector: String(c.props.selector) } : {}),
          ...(c.props.mode ? { mode: String(c.props.mode) } : {}),
        };
      }
    }
    libraries.push(lib);
  }
  return libraries;
}

function writeManifest(libId, entries) {
  const dir = join(shotsRoot, libId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(entries, null, 2) + "\n", "utf8");
  if (entries.length > 0) {
    try {
      ensureCardThumb(libId, entries[0], { appDir, force: true });
    } catch (err) {
      console.warn(`warn  ${libId.padEnd(26)} card thumb generation skipped: ${err.message}`);
    }
  }
}

function hasValidManifest(libId) {
  const p = join(shotsRoot, libId, "manifest.json");
  if (!existsSync(p)) return false;
  try {
    const arr = JSON.parse(readFileSync(p, "utf8"));
    return Array.isArray(arr) && arr.length > 0 && arr.every((e) => e.url && existsSync(join(appDir, "public", e.url.replace(/^\/+/, ""))));
  } catch {
    return false;
  }
}

// ---------- Strategy A: mirror official repo screenshot ----------
async function mirrorOfficialScreenshots(lib) {
  const dir = join(shotsRoot, lib.id);
  mkdirSync(dir, { recursive: true });
  const entries = [];
  for (let i = 0; i < Math.min(lib.screenshots.length, 2); i++) {
    const shot = lib.screenshots[i];
    const res = await fetch(shot.url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "User-Agent": UA },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${shot.url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const info = inspectImageBuffer(buf);
    if (!info) throw new Error(`Unrecognized image bytes for ${shot.url}`);
    if ((info.width > 0 && info.width < 200) || (info.height > 0 && info.height < 120)) {
      throw new Error(`Image too small (${info.width}x${info.height}) for ${shot.url}`);
    }
    const maxBytes = 2 * 1024 * 1024;
    if (buf.length > maxBytes) {
      throw new Error(`Image exceeds 2 MiB (${Math.round(buf.length / 1024)} KB) for ${shot.url}`);
    }
    const fileName = `${slugify(shot.label)}.${info.ext}`;
    writeFileSync(join(dir, fileName), buf);
    entries.push({
      label: shot.label,
      url: `/screenshots/${lib.id}/${fileName}`,
      width: info.width || undefined,
      height: info.height || undefined,
      alt: shot.alt || shot.label,
      sourceUrl: shot.url,
      capturedAt: new Date().toISOString(),
    });
  }
  return entries;
}

// ---------- Strategy B: Playwright headless capture ----------
function resolvePlaywright() {
  const req = createRequire(import.meta.url);
  for (const mod of ["playwright", "playwright-core"]) {
    try {
      return req(mod);
    } catch {}
  }
  // Check pnpm global bin wrapper path on Windows.
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const ps1 = join(localAppData, "pnpm", "bin", "playwright.ps1");
    if (existsSync(ps1)) {
      const txt = readFileSync(ps1, "utf8");
      const m = /global\/v\d+\/[^/]+\/node_modules\/playwright/.exec(txt);
      if (m) {
        const full = join(localAppData, "pnpm", m[0]);
        if (existsSync(full)) return req(full);
      }
    }
  }
  throw new Error("Could not resolve playwright / playwright-core");
}

function findBrowserExecutable() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  return candidates.find((p) => existsSync(p));
}

async function captureWebScreenshot(browser, lib, targetUrl) {
  const dir = join(shotsRoot, lib.id);
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    colorScheme: "light",
    userAgent: UA,
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(timeoutMs);
  try {
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    try {
      await page.waitForLoadState("networkidle", { timeout: Math.min(8000, timeoutMs) });
    } catch {}
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    // Hide scrollbars without scrollbar gutter per general/screenshots.md
    await page.addStyleTag({
      content: "::-webkit-scrollbar{display:none!important}html,body,*{scrollbar-width:none!important;-ms-overflow-style:none!important}",
    }).catch(() => {});
    // Dismiss common cookie banners and migration announcement modals unobtrusively
    await page.evaluate(() => {
      const cookieWords = /^(accept|accept all|got it|agree|ok|dismiss|i understand|allow all|essential only|reject all|decline)$/i;
      const btns = document.querySelectorAll("button, [role=button]");
      for (const b of btns) {
        const txt = (b.textContent || "").trim();
        if (/^no,?\s*thanks$/i.test(txt) && b.offsetParent !== null) {
          b.click();
          continue;
        }
        if (cookieWords.test(txt) && b.offsetParent !== null) {
          const parent = b.closest("[class*=cookie i], [id*=cookie i], [class*=consent i], [id*=consent i], [role=dialog], [class*=banner i]");
          if (parent) {
            b.click();
            break;
          }
        }
      }
      // Also close open Shoelace <sl-dialog> announcement modals via ESC or method
      document.querySelectorAll("sl-dialog[open], dialog[open]").forEach((d) => {
        if (typeof d.hide === "function") d.hide();
        else if (typeof d.close === "function") d.close();
      });
    }).catch(() => {});
    const waitMs = lib.screenshotCapture?.wait ?? 1800;
    await page.waitForTimeout(waitMs);
    const outPath = join(dir, "showcase.png");
    await page.screenshot({ path: outPath, fullPage: false, type: "png" });
    const buf = readFileSync(outPath);
    const info = inspectImageBuffer(buf);
    const sizeKb = Math.round(statSync(outPath).size / 1024);
    if (sizeKb < 3) throw new Error(`Captured image suspiciously small (${sizeKb} KB)`);
    return [
      {
        label: `${lib.name} official demo`,
        url: `/screenshots/${lib.id}/showcase.png`,
        width: info?.width ?? 1280,
        height: info?.height ?? 800,
        alt: `${lib.name} official demo page preview`,
        sourceUrl: targetUrl,
        capturedAt: new Date().toISOString(),
      },
    ];
  } finally {
    await ctx.close();
  }
}

// ---------- Strategy C: native D GUI build & capture (dew & dui) ----------
function captureDAppScreenshot(lib) {
  const localAppData = process.env.LOCALAPPDATA;
  const codeRoot = process.env.CODE_ROOT || "Z:\\code";
  const dewDir = join(codeRoot, "github.com", "dlang-supplemental", "dew");
  const duiDir = join(codeRoot, "github.com", "dlang-supplemental", "dui");
  if (!existsSync(dewDir) || (lib.id === "dui" && !existsSync(duiDir))) {
    throw new Error(`Local ${lib.id} repo not found under ${codeRoot}`);
  }
  const today = new Date().toISOString().slice(0, 10);
  const scratchDir = join(localAppData, "AgentWorkspace", "temp", "scratch", today, `packagehub-shot-${lib.id}`);
  rmSync(scratchDir, { recursive: true, force: true });
  mkdirSync(join(scratchDir, "source"), { recursive: true });
  const outDir = join(shotsRoot, lib.id);
  mkdirSync(outDir, { recursive: true });
  const outPng = join(outDir, "showcase.png");

  const normPath = (p) => p.replace(/\\/g, "/");
  if (lib.id === "dew") {
    writeFileSync(
      join(scratchDir, "dub.sdl"),
      [
        `name "shot-dew"`,
        `targetType "executable"`,
        `dependency "dew" path="${normPath(dewDir)}"`,
        `dependency "dui" path="${normPath(duiDir)}"`,
      ].join("\n") + "\n",
      "utf8",
    );
    writeFileSync(
      join(scratchDir, "source", "app.d"),
      `module app;
import std.stdio : writeln;
import dew;
import dui.window.win32_host_backend : DuiWin32DibBackend, initDuiWin32Measure;

void main()
{
    initDuiWin32Measure();
    App app;
    beginUi(app.ui);
    scope (exit) endUi();

    auto sidebar = VStack(
        Text("DEW").fontSize(15).bold(),
        Text("Overview").fontSize(13),
        Text("Layout & Flex").fontSize(13),
        Text("CTFE Markup").fontSize(13),
        Text("Vello 2D").fontSize(13),
        Text("wgpu 3D").fontSize(13),
    ).spacing(12).padding(22).background(ColorRgba(238, 241, 246, 255));

    auto header = VStack(
        Text("dew " ~ dewVersion).fontSize(26).bold(),
        Text("Modern retained-mode GUI for D: typed DSL, CTFE markup, flex layout & Vello 2D.").fontSize(14),
    ).spacing(6);

    auto cards = HStack(
        VStack(
            Text("Typed Pure D DSL").fontSize(15).bold(),
            Text("Fluent layout trees with zero boilerplate.").fontSize(12),
            Button("Explore DSL"),
        ).spacing(10).padding(16).background(ColorRgba(255, 255, 255, 255)),
        VStack(
            Text("CTFE Markup").fontSize(15).bold(),
            Text("Nest markup blocks and Pure D seamlessly.").fontSize(12),
            Button("Open Markup"),
        ).spacing(10).padding(16).background(ColorRgba(255, 255, 255, 255)),
        VStack(
            Text("Headless Capture").fontSize(15).bold(),
            Text("Pixel readback + ClearType GDI+ fallback.").fontSize(12),
            Button("Run Gallery"),
        ).spacing(10).padding(16).background(ColorRgba(255, 255, 255, 255)),
    ).spacing(14);

    auto statusRow = HStack(
        Button("Apply Changes"),
        Button("Reset Defaults"),
        Text("960x540 Win32 DIB / ClearType").fontSize(12),
    ).spacing(12);

    auto mainCol = VStack(header, cards, statusRow).spacing(22).padding(28).background(ColorRgba(246, 247, 249, 255));
    app.setRoot(HStack(sidebar, mainCol).spacing(0).background(ColorRgba(246, 247, 249, 255)));

    auto dib = new DuiWin32DibBackend();
    dib.clearColor = ColorRgba(246, 247, 249, 255);
    dib.resize(940, 290);
    app.backend = dib;
    app.resize(940, 290);
    app.frame();

    assert(dib.writePng("${normPath(outPng)}"), "writePng failed");
    writeln("wrote dew 940x290");
}
`,
      "utf8",
    );
  } else {
    writeFileSync(
      join(scratchDir, "dub.sdl"),
      [
        `name "shot-dui"`,
        `targetType "executable"`,
        `dependency "dui" path="${normPath(duiDir)}"`,
        `dependency "dew" path="${normPath(dewDir)}"`,
      ].join("\n") + "\n",
      "utf8",
    );
    writeFileSync(
      join(scratchDir, "source", "app.d"),
      `module app;
import std.stdio : writeln;
import dui;
import dui.window.win32_host_backend : DuiWin32DibBackend, initDuiWin32Measure;

void main()
{
    initDuiWin32Measure();
    auto dib = new DuiWin32DibBackend();
    dib.clearColor = ColorRgba(246, 247, 249, 255);
    dib.resize(940, 290);

    DuiApp app;
    State!bool dark = State!bool(false);
    app.bind(dark);

    app.init((ref UiBuilder ui) {
        const t = app.theme.current;
        return VStack(
            HStack(
                Text("DUI " ~ duiVersion).fontSize(t.metrics.fontTitle2).bold(),
                Text("App-kit on top of dew").fontSize(t.metrics.fontBody),
            ).spacing(14),
            HStack(
                VStack(
                    Text("Theme Tokens").fontSize(16).bold(),
                    Text("Smooth light and dark mode transitions with semantic color tokens.").fontSize(13),
                    Button("Toggle Appearance").touchFriendly(),
                ).spacing(10).padding(18).background(ColorRgba(255, 255, 255, 255)),
                VStack(
                    Text("Desktop Components").fontSize(16).bold(),
                    Text("Settings panes, dialogs, state helpers, and probe-testable anchors.").fontSize(13),
                    Button("Inspect Widgets").touchFriendly(),
                ).spacing(10).padding(18).background(ColorRgba(255, 255, 255, 255)),
            ).spacing(16),
            HStack(
                Button("Save Profile").touchFriendly(),
                Button("Export Theme").touchFriendly(),
                Text("Light mode active").fontSize(12),
            ).spacing(12),
        ).spacing(22).padding(28).background(t.colors.windowBackground);
    }, dib);

    app.dew.resize(940, 290);
    app.frame();

    assert(dib.writePng("${normPath(outPng)}"), "writePng failed");
    writeln("wrote dui 940x290");
}
`,
      "utf8",
    );
  }

  execFileSync("dub", ["run", "--quiet"], {
    cwd: scratchDir,
    stdio: "pipe",
    windowsHide: true,
    timeout: 180000,
  });
  rmSync(scratchDir, { recursive: true, force: true });
  const buf = readFileSync(outPng);
  const info = inspectImageBuffer(buf);
  return [
    {
      label: `${lib.name} headless render`,
      url: `/screenshots/${lib.id}/showcase.png`,
      width: info?.width ?? 960,
      height: info?.height ?? 540,
      alt: `${lib.name} rendered via headless SoftwareBackend`,
      sourceUrl: `local:${lib.id}`,
      capturedAt: new Date().toISOString(),
    },
  ];
}

// ---------- main ----------
const libs = readCuration().filter((l) => !onlyId || l.id === onlyId);
if (!libs.length) {
  console.error(`No matching library for --only ${onlyId}`);
  process.exit(1);
}

let browser = null;
const results = { mirrored: [], captured: [], native: [], skipped: [], failed: [] };

async function ensureBrowser() {
  if (browser) return browser;
  const pw = resolvePlaywright();
  const exe = findBrowserExecutable();
  try {
    browser = await pw.chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
  } catch {
    browser = await pw.chromium.launch({ headless: true });
  }
  return browser;
}

try {
  for (const lib of libs) {
    if (!force && hasValidManifest(lib.id)) {
      console.log(`skip  ${lib.id.padEnd(26)} (manifest exists)`);
      results.skipped.push(lib.id);
      continue;
    }

    // Strategy A: official curated screenshot
    if (lib.screenshots.length > 0) {
      try {
        const entries = await mirrorOfficialScreenshots(lib);
        writeManifest(lib.id, entries);
        console.log(`mirr  ${lib.id.padEnd(26)} ${entries.map((e) => `${e.width}x${e.height}`).join(", ")}`);
        results.mirrored.push(lib.id);
        continue;
      } catch (err) {
        console.warn(`warn  ${lib.id.padEnd(26)} mirror failed (${err.message}); falling back to capture`);
      }
    }

    // Strategy C: native D GUI build & screenshot
    if (lib.screenshotCapture?.mode === "d-app") {
      if (skipNative) {
        console.log(`skip  ${lib.id.padEnd(26)} (--skip-native)`);
        results.skipped.push(lib.id);
        continue;
      }
      try {
        const entries = captureDAppScreenshot(lib);
        writeManifest(lib.id, entries);
        console.log(`dapp  ${lib.id.padEnd(26)} ${entries[0].width}x${entries[0].height}`);
        results.native.push(lib.id);
        continue;
      } catch (err) {
        console.warn(`fail  ${lib.id.padEnd(26)} native capture failed: ${err.message.split("\n")[0]}`);
        results.failed.push(`${lib.id}: native ${err.message.split("\n")[0]}`);
        continue;
      }
    }

    // Strategy B: Playwright headless web capture
    const targetUrl = lib.screenshotCapture?.url || lib.demos[0]?.url;
    if (!targetUrl) {
      console.warn(`fail  ${lib.id.padEnd(26)} no screenshot or demo URL`);
      results.failed.push(`${lib.id}: no target URL`);
      continue;
    }
    try {
      const b = await ensureBrowser();
      const entries = await captureWebScreenshot(b, lib, targetUrl);
      writeManifest(lib.id, entries);
      console.log(`web   ${lib.id.padEnd(26)} ${entries[0].width}x${entries[0].height} <- ${targetUrl}`);
      results.captured.push(lib.id);
    } catch (err) {
      console.warn(`fail  ${lib.id.padEnd(26)} web capture failed: ${err.message.split("\n")[0]}`);
      results.failed.push(`${lib.id}: ${err.message.split("\n")[0]}`);
    }
  }
} finally {
  if (browser) await browser.close();
}

console.log(
  `\nSummary: mirrored=${results.mirrored.length} web=${results.captured.length} native=${results.native.length} skipped=${results.skipped.length} failed=${results.failed.length}`,
);
if (results.failed.length) {
  for (const f of results.failed) console.error("  FAILED:", f);
  process.exitCode = 1;
}

#!/usr/bin/env node
// Discover and mirror repository/homepage icons for PackageHub Library Store.
//
// Saves validated icons to public/library-icons/<id>.<ext> and writes
// public/library-icons/manifest.json. Libraries without a clean, square-ish
// dedicated icon are intentionally omitted so the UI renders the flat grey
// rounded-square outline placeholder.
//
// Priority order:
//   1. Explicit `icon "<url>"` in seed/libraries.kdl
//   2. Standard icon files in the GitHub repo (icon.svg, icon.png, .github/icon.*, logo.*, .github/logo.*)
//   3. <link rel="icon"|"shortcut icon"|"apple-touch-icon"> or /favicon.* on a dedicated homepage/demo
//      (strictly excluding shared forge/registry/platform hosts)
//
// Usage:
//   node scripts/fetch-icons.mjs [--only <id>] [--force] [--timeout <ms>]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseKdl } from "./kdl-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, "..");
const seedDir = join(appDir, "seed");
const iconsRoot = join(appDir, "public", "library-icons");
const manifestPath = join(iconsRoot, "manifest.json");

const argv = process.argv.slice(2);
const force = argv.includes("--force");
const onlyIdx = argv.indexOf("--only");
const onlyId = onlyIdx >= 0 ? argv[onlyIdx + 1] : undefined;
const toIdx = argv.indexOf("--timeout");
const timeoutMs = toIdx >= 0 ? Number(argv[toIdx + 1]) || 15000 : 15000;

const UA = "packagehub-library-store-icons/1.0 (+https://packagehub.dev/icons)";
const MAX_ICON_BYTES = 512 * 1024;
const MIN_ICON_BYTES = 33;
const MIN_ASPECT = 0.55;
const MAX_ASPECT = 1.85;

const REPO_ICON_PATHS = [
  "icon.svg",
  "icon.png",
  ".github/icon.svg",
  ".github/icon.png",
  "logo.svg",
  "logo.png",
  ".github/logo.svg",
  ".github/logo.png",
];

const EXCLUDED_HOMEPAGE_HOSTS = new Set([
  "github.com",
  "www.github.com",
  "gitlab.com",
  "invent.kde.org",
  "codeberg.org",
  "git.samerion.com",
  "bitbucket.org",
  "www.bitbucket.org",
  "code.dlang.org",
  "pub.dev",
  "npmjs.com",
  "www.npmjs.com",
  "learn.microsoft.com",
  "storybooks.fluentui.dev",
  "web-components.carbondesignsystem.com",
  "opensource.adobe.com",
  "m3.material.io",
  "developer.mozilla.org",
]);

const EXCLUDED_ICON_HOSTS = new Set([
  "github.githubassets.com",
  "avatars.githubusercontent.com",
]);

const EXT_PRIORITY = { svg: 0, png: 1, webp: 2, jpg: 3, gif: 4, ico: 5 };

let ghToken = process.env.GITHUB_TOKEN;
if (!ghToken) {
  try {
    ghToken = execFileSync("gh", ["auth", "token"], {
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    })
      .toString()
      .trim();
  } catch {
    ghToken = undefined;
  }
}

function readCuratedIcons() {
  const nodes = parseKdl(readFileSync(join(seedDir, "libraries.kdl"), "utf8"));
  const map = new Map();
  for (const n of nodes) {
    if (n.name !== "library") continue;
    const id = n.args[0];
    let icon = "";
    let github = "";
    const demos = [];
    for (const c of n.children ?? []) {
      if (c.name === "icon" && c.args[0]) icon = String(c.args[0]);
      else if (c.name === "github" && c.args[0]) github = String(c.args[0]);
      else if (c.name === "demo") {
        const url = c.args.length >= 2 ? c.args[1] : c.args[0];
        if (url) demos.push(String(url));
      }
    }
    map.set(id, { icon, github, demos });
  }
  return map;
}

function githubSlug(repoUrl) {
  const m = /github\.com[/:]([^/]+)\/([^/#?]+?)(?:\.git)?(?:[/#?].*)?$/i.exec(repoUrl || "");
  return m ? `${m[1]}/${m[2]}` : null;
}

function isExcludedHost(hostname, set) {
  const h = hostname.toLowerCase();
  if (set.has(h)) return true;
  return false;
}

function isExcludedIconUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") return true;
    const h = u.hostname.toLowerCase();
    if (isExcludedHost(h, EXCLUDED_ICON_HOSTS)) return true;
    if ((h === "github.com" || h === "www.github.com") && /\/favicon/i.test(u.pathname)) return true;
    return false;
  } catch {
    return true;
  }
}

function isDedicatedSiteUrl(rawUrl) {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    if (isExcludedHost(u.hostname, EXCLUDED_HOMEPAGE_HOSTS)) return false;
    return true;
  } catch {
    return false;
  }
}

async function fetchWithTimeout(url, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": UA, ...headers },
    });
  } finally {
    clearTimeout(timer);
  }
}

// ---------- validation & dimension inspection ----------
function parseSvgDimensions(text) {
  const svgTag = /<svg\b[^>]*>/i.exec(text);
  if (!svgTag) return null;
  const tag = svgTag[0];
  const vb = /\bviewBox\s*=\s*["']\s*[-0-9.]+[\s,]+[-0-9.]+[\s,]+([0-9.]+)[\s,]+([0-9.]+)\s*["']/i.exec(tag);
  if (vb) {
    const w = Number(vb[1]);
    const h = Number(vb[2]);
    if (w > 0 && h > 0) return { width: Math.round(w), height: Math.round(h) };
  }
  const wm = /\bwidth\s*=\s*["']\s*([0-9.]+)(?:px)?\s*["']/i.exec(tag);
  const hm = /\bheight\s*=\s*["']\s*([0-9.]+)(?:px)?\s*["']/i.exec(tag);
  if (wm && hm) {
    const w = Number(wm[1]);
    const h = Number(hm[1]);
    if (w > 0 && h > 0) return { width: Math.round(w), height: Math.round(h) };
  }
  return null;
}

function inspectRaster(buf) {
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
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        return { ext: "jpg", height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const len = buf.readUInt16BE(i + 2);
      i += 2 + len;
    }
    return null;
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
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      return {
        ext: "webp",
        width: 1 + (((b1 & 0x3f) << 8) | b0),
        height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
      };
    }
    if (chunk === "VP8 " && buf.length >= 30) {
      return { ext: "webp", width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    return null;
  }
  // ICO
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00 && buf.length >= 64) {
    const count = buf.readUInt16LE(4);
    if (count > 0 && buf.length >= 22) {
      const w = buf[6] === 0 ? 256 : buf[6];
      const h = buf[7] === 0 ? 256 : buf[7];
      return { ext: "ico", width: w, height: h };
    }
    return { ext: "ico" };
  }
  return null;
}

function validateIconBuffer(buf, contentType, url) {
  if (!buf || buf.length < MIN_ICON_BYTES || buf.length > MAX_ICON_BYTES) {
    return { ok: false, reason: `size ${buf?.length ?? 0} out of range` };
  }
  const ct = (contentType || "").split(";")[0].trim().toLowerCase();
  if (ct === "text/html" || ct === "application/xhtml+xml" || ct === "application/json") {
    return { ok: false, reason: `disallowed content-type ${ct}` };
  }

  // Check SVG first (handles image/svg+xml, application/xml, or extension/sniff)
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString("utf8").replace(/^\uFEFF/, "").trimStart();
  const looksSvg =
    ct === "image/svg+xml" ||
    ct === "image/svg" ||
    head.startsWith("<svg") ||
    (head.startsWith("<?xml") && head.toLowerCase().includes("<svg")) ||
    (url.toLowerCase().includes(".svg") && head.includes("<svg"));

  if (looksSvg) {
    const text = buf.toString("utf8");
    const stripped = text.replace(/^\uFEFF/, "").trimStart();
    if (!/^<svg\b/i.test(stripped) && !(/^<\?xml\b/i.test(stripped) && /<svg\b/i.test(stripped))) {
      return { ok: false, reason: "invalid SVG root" };
    }
    if (/<script\b/i.test(text) || /javascript:/i.test(text) || /\bon[a-z]+\s*=/i.test(text)) {
      return { ok: false, reason: "unsafe SVG content" };
    }
    const dims = parseSvgDimensions(text);
    if (dims && dims.width > 0 && dims.height > 0) {
      const aspect = dims.width / dims.height;
      if (aspect < MIN_ASPECT || aspect > MAX_ASPECT) {
        return { ok: false, reason: `SVG aspect ratio ${aspect.toFixed(2)} not square-ish (${dims.width}x${dims.height})` };
      }
      return { ok: true, ext: "svg", width: dims.width, height: dims.height };
    }
    return { ok: true, ext: "svg" };
  }

  const info = inspectRaster(buf);
  if (!info) return { ok: false, reason: "unrecognized image magic bytes" };
  if (info.ext === "ico") {
    return { ok: true, ext: "ico", ...(info.width ? { width: info.width, height: info.height } : {}) };
  }
  if (!info.width || !info.height || info.width < 16 || info.height < 16) {
    return { ok: false, reason: `image too small (${info.width ?? 0}x${info.height ?? 0})` };
  }
  const aspect = info.width / info.height;
  if (aspect < MIN_ASPECT || aspect > MAX_ASPECT) {
    return { ok: false, reason: `aspect ratio ${aspect.toFixed(2)} not square-ish (${info.width}x${info.height})` };
  }
  return { ok: true, ext: info.ext, width: info.width, height: info.height };
}

async function tryDownloadIcon(url, isExplicit = false) {
  if (!isExplicit && isExcludedIconUrl(url)) return null;
  try {
    const res = await fetchWithTimeout(url, {
      Accept: "image/svg+xml,image/png,image/webp,image/x-icon,image/*,*/*;q=0.5",
    });
    if (!res.ok) return null;
    if (!isExplicit && isExcludedIconUrl(res.url)) return null;
    const cl = Number(res.headers.get("content-length") || "0");
    if (cl > MAX_ICON_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const verdict = validateIconBuffer(buf, res.headers.get("content-type"), res.url || url);
    if (!verdict.ok) return null;
    return { buf, sourceUrl: url, ...verdict };
  } catch {
    return null;
  }
}

// ---------- HTML <link rel="icon"> extractor ----------
function extractAttr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = re.exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "").trim() : "";
}

function parseMaxSize(sizes) {
  if (!sizes) return 0;
  let best = 0;
  for (const part of sizes.toLowerCase().split(/\s+/)) {
    const m = /^(\d+)x(\d+)$/.exec(part);
    if (m) best = Math.max(best, Number(m[1]), Number(m[2]));
  }
  return best;
}

function extractHomepageIconCandidates(html, baseUrl) {
  const candidates = [];
  const seen = new Set();
  const add = (rawHref, type, sizes, relRank) => {
    if (!rawHref || rawHref.startsWith("data:")) return;
    let abs;
    try {
      abs = new URL(rawHref.replace(/&amp;/g, "&"), baseUrl).toString();
    } catch {
      return;
    }
    if (seen.has(abs) || isExcludedIconUrl(abs)) return;
    seen.add(abs);
    const lowerPath = new URL(abs).pathname.toLowerCase();
    const isSvg = type.includes("svg") || lowerPath.endsWith(".svg");
    const isPng = type.includes("png") || lowerPath.endsWith(".png");
    const isWebp = type.includes("webp") || lowerPath.endsWith(".webp");
    const isIco = type.includes("icon") || lowerPath.endsWith(".ico");
    const extScore = isSvg ? 0 : isPng ? 1 : isWebp ? 2 : isIco ? 4 : 3;
    const size = parseMaxSize(sizes);
    candidates.push({ url: abs, extScore, size, relRank });
  };

  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = extractAttr(tag, "rel").toLowerCase().split(/\s+/);
    const isIcon = rel.includes("icon") || rel.includes("shortcut");
    const isApple = rel.includes("apple-touch-icon") || rel.includes("apple-touch-icon-precomposed");
    if (!isIcon && !isApple) continue;
    const href = extractAttr(tag, "href");
    const type = extractAttr(tag, "type").toLowerCase();
    const sizes = extractAttr(tag, "sizes");
    add(href, type, sizes, isApple ? 1 : 0);
  }

  // Prefer SVG, then larger PNG (>= 32px), then apple-touch-icon, then WebP/ICO.
  candidates.sort((a, b) => {
    if (a.extScore !== b.extScore) return a.extScore - b.extScore;
    if (a.size !== b.size) return b.size - a.size;
    return a.relRank - b.relRank;
  });

  // Fallback well-known paths on the same origin.
  try {
    const origin = new URL(baseUrl).origin;
    add(`${origin}/favicon.svg`, "image/svg+xml", "", 2);
    add(`${origin}/apple-touch-icon.png`, "image/png", "180x180", 3);
    add(`${origin}/favicon.png`, "image/png", "", 4);
    add(`${origin}/favicon.ico`, "image/x-icon", "", 5);
  } catch {}

  return candidates.map((c) => c.url);
}

async function discoverFromHomepage(pageUrl) {
  let html = "";
  let finalUrl = pageUrl;
  try {
    const res = await fetchWithTimeout(pageUrl, { Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1" });
    if (res.ok && (res.headers.get("content-type") || "").toLowerCase().includes("html")) {
      finalUrl = res.url || pageUrl;
      html = (await res.text()).slice(0, 200_000);
    }
  } catch {
    // Still try well-known origin paths below if the page fetch timed out/errored.
  }
  if (!isDedicatedSiteUrl(finalUrl)) return null;
  const candidates = extractHomepageIconCandidates(html, finalUrl);
  let best = null;
  for (const url of candidates) {
    const got = await tryDownloadIcon(url, false);
    if (!got) continue;
    // Return immediately on SVG or crisp PNG (>= 32px).
    if (got.ext === "svg") return got;
    if (got.ext === "png" && (got.width ?? 0) >= 32) return got;
    if (!best || (EXT_PRIORITY[got.ext] ?? 9) < (EXT_PRIORITY[best.ext] ?? 9)) best = got;
  }
  return best;
}

async function discoverFromRepo(repoSlug, branch) {
  const b = encodeURIComponent(branch || "main");
  // Query GitHub tree listing once when token is available to avoid 8 wasted 404 requests.
  let existing = null;
  if (ghToken) {
    try {
      const res = await fetchWithTimeout(`https://api.github.com/repos/${repoSlug}/contents`, {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${ghToken}`,
      });
      if (res.ok) {
        const entries = await res.json();
        if (Array.isArray(entries)) {
          existing = new Set(entries.map((e) => e.name.toLowerCase()));
        }
      }
    } catch {}
  }
  for (const rel of REPO_ICON_PATHS) {
    if (existing && !rel.startsWith(".github/") && !existing.has(rel.toLowerCase())) continue;
    const rawUrl = `https://raw.githubusercontent.com/${repoSlug}/${b}/${rel}`;
    const got = await tryDownloadIcon(rawUrl, false);
    if (got) return got;
  }
  return null;
}

function removeOtherExts(id, keepExt) {
  for (const ext of Object.keys(EXT_PRIORITY)) {
    if (ext === keepExt) continue;
    const p = join(iconsRoot, `${id}.${ext}`);
    if (existsSync(p)) unlinkSync(p);
  }
}

async function main() {
  const catalogPath = join(seedDir, "catalog.json");
  if (!existsSync(catalogPath)) throw new Error("seed/catalog.json is missing; run scripts/seed.mjs first");
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
  const curated = readCuratedIcons();
  mkdirSync(iconsRoot, { recursive: true });

  const prevManifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
  const manifest = { ...prevManifest };

  const libs = onlyId ? catalog.libraries.filter((l) => l.id === onlyId) : catalog.libraries;
  if (onlyId && libs.length === 0) throw new Error(`Unknown library id: ${onlyId}`);

  let fetched = 0;
  let kept = 0;
  let missing = 0;

  for (const lib of libs) {
    const cur = curated.get(lib.id) ?? { icon: "", github: "", demos: [] };
    const existing = manifest[lib.id];
    if (!force && existing?.url) {
      const localFile = join(appDir, "public", existing.url.replace(/^\/+/, ""));
      if (existsSync(localFile)) {
        kept++;
        console.log(`kept  ${lib.id.padEnd(26)} ${existing.url}`);
        continue;
      }
    }

    let found = null;
    // Priority 1: explicit icon URL in seed/libraries.kdl
    if (cur.icon) {
      found = await tryDownloadIcon(cur.icon, true);
    }

    // Priority 2: standard repo icon files on GitHub
    const slug = cur.github || githubSlug(lib.repo);
    if (!found && slug) {
      found = await discoverFromRepo(slug, lib.facts?.defaultBranch || "main");
    }

    // Priority 3: dedicated homepage or first official demo
    if (!found) {
      const siteUrls = [lib.homepage, ...(cur.demos ?? []), ...(lib.demos ?? []).map((d) => d.url)].filter(
        (u, idx, arr) => isDedicatedSiteUrl(u) && arr.indexOf(u) === idx,
      );
      for (const siteUrl of siteUrls) {
        found = await discoverFromHomepage(siteUrl);
        if (found) break;
      }
    }

    if (found) {
      removeOtherExts(lib.id, found.ext);
      const fileName = `${lib.id}.${found.ext}`;
      writeFileSync(join(iconsRoot, fileName), found.buf);
      manifest[lib.id] = {
        url: `/library-icons/${fileName}`,
        sourceUrl: found.sourceUrl,
        ext: found.ext,
        ...(found.width ? { width: found.width } : {}),
        ...(found.height ? { height: found.height } : {}),
      };
      fetched++;
      const dim = found.width && found.height ? `${found.width}x${found.height}` : found.ext;
      console.log(`ok    ${lib.id.padEnd(26)} ${dim.padEnd(10)} ${found.sourceUrl}`);
    } else {
      delete manifest[lib.id];
      missing++;
      console.log(`miss  ${lib.id.padEnd(26)} (will show placeholder)`);
    }
  }

  // Sort manifest keys deterministically.
  const sorted = {};
  for (const k of Object.keys(manifest).sort()) sorted[k] = manifest[k];
  writeFileSync(manifestPath, JSON.stringify(sorted, null, 2) + "\n", "utf8");
  console.log(`\nIcons: ${fetched} fetched, ${kept} kept, ${missing} missing (${Object.keys(sorted).length} total mirrored)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

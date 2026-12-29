#!/usr/bin/env node
// Seed the PackageHub Library Store catalog (D1 database "packagehub-catalog").
//
//   node scripts/seed.mjs                  read facts from registries, write seed/catalog.json and seed/out/seed.sql
//   node scripts/seed.mjs --offline        rebuild seed/out/seed.sql from seed/catalog.json + libraries.kdl + screenshots manifests
//   node scripts/seed.mjs --apply local    ...then apply it to the local (wrangler dev) database
//   node scripts/seed.mjs --apply remote   ...then apply it to the deployed database
//
// The curated list is seed/libraries.kdl. Every fact (summary, license, versions, dates,
// download URLs) comes from npm, pub.dev, the DUB registry or GitHub at seed time.
// Running it again is safe: rows are upserted, and a library's revision only moves when its facts change.
// GitHub requests use GITHUB_TOKEN, or "gh auth token" when gh is signed in.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseKdl } from "./kdl-lite.mjs";
import { ensureCardThumb } from "./thumb-lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, "..");
const seedDir = join(appDir, "seed");
const outDir = join(seedDir, "out");
const publicShotsDir = join(appDir, "public", "screenshots");
const publicIconsManifest = join(appDir, "public", "library-icons", "manifest.json");
const DB_NAME = "packagehub-catalog";
const SITE_URL = "https://packagehub.dev";
const MAX_VERSIONS = 10;

const argv = process.argv.slice(2);
const offline = argv.includes("--offline");
const applyIdx = argv.indexOf("--apply");
const applyTarget = applyIdx >= 0 ? argv[applyIdx + 1] : undefined;
if (applyTarget && !["local", "remote"].includes(applyTarget)) {
  console.error("--apply takes local or remote");
  process.exit(2);
}

// ---------- curated list ----------
function readCuration() {
  const nodes = parseKdl(readFileSync(join(seedDir, "libraries.kdl"), "utf8"));
  const ecosystems = [];
  const collections = [];
  const publishers = [];
  const libraries = [];
  for (const n of nodes) {
    if (n.name === "ecosystem") ecosystems.push({ id: n.args[0], name: n.props.name, summary: n.props.summary ?? "", sort: n.props.sort ?? 0 });
    else if (n.name === "collection")
      collections.push({ id: n.args[0], ecosystem: n.props.ecosystem, name: n.props.name, summary: n.props.summary ?? "", sort: n.props.sort ?? 0 });
    else if (n.name === "publisher") {
      const pub = {
        id: String(n.args[0]),
        name: String(n.props.name ?? n.args[0]),
        url: String(n.props.url ?? ""),
        iconSourceKind: "",
        iconSourceUrl: "",
        iconResolvedUrl: "",
        identityPin: null,
      };
      for (const c of n.children ?? []) {
        if (c.name === "identity" && c.args[0]) {
          pub.iconSourceKind = "identity";
          pub.iconSourceUrl = String(c.args[0]);
          pub.identityPin = { role: String(c.props.role ?? "mark"), colorway: String(c.props.colorway ?? "full") };
        } else if (c.name === "icon" && c.args[0]) {
          const url = String(c.args[0]);
          pub.iconSourceKind = /^https:\/\/github\.com\/[^/]+\.png/i.test(url) ? "github-avatar" : "url";
          pub.iconSourceUrl = url;
          pub.iconResolvedUrl = url;
        } else if (c.name === "fallback-icon" && c.args[0]) {
          pub.iconResolvedUrl = String(c.args[0]);
        } else throw new Error(`publisher ${pub.id}: unknown field ${c.name}`);
      }
      publishers.push(pub);
    } else if (n.name === "library") {
      const lib = {
        id: n.args[0],
        name: n.props.display ?? n.args[0],
        ecosystem: n.props.ecosystem,
        kind: "component",
        publisherId: "",
        rating: null,
        capabilities: null,
        host: null,
        takeaway: "",
        caveats: [],
        supersededBy: "",
        collections: [],
        tags: [],
        demos: [],
        examples: [],
        screenshots: [],
        related: [],
        demoRun: null,
        screenshotCapture: null,
        icon: "",
        featured: false,
      };
      for (const c of n.children) {
        if (c.name === "npm" || c.name === "pub" || c.name === "dub") lib.source = { kind: c.name, name: c.args[0] };
        else if (c.name === "github") lib.github = c.args[0];
        else if (c.name === "gitlab") lib.gitlab = c.args[0];
        else if (c.name === "forgejo") lib.forgejo = c.args[0];
        else if (c.name === "kind") lib.kind = String(c.args[0] ?? "component");
        else if (c.name === "publisher") lib.publisherId = String(c.args[0] ?? "");
        else if (c.name === "rating") {
          const has5 = ["architecture", "capabilities", "integration", "coverage"].some((k) => c.props[k] !== undefined);
          lib.rating = {
            ...(has5
              ? {
                  architecture: Number(c.props.architecture ?? 0),
                  capabilities: Number(c.props.capabilities ?? 0),
                  integration: Number(c.props.integration ?? 0),
                  coverage: Number(c.props.coverage ?? 0),
                  maintenance: Number(c.props.maintenance ?? 0),
                }
              : {
                  completeness: Number(c.props.completeness ?? 0),
                  modernity: Number(c.props.modernity ?? 0),
                  maintenance: Number(c.props.maintenance ?? 0),
                }),
            tier: ["solid", "rising", "niche", "legacy", "caution"].includes(String(c.props.tier ?? "")) ? String(c.props.tier) : null,
            confidence: ["hands-on", "code-audit", "registry-review"].includes(String(c.props.confidence ?? ""))
              ? String(c.props.confidence)
              : "",
            reviewed: c.props.reviewed ? String(c.props.reviewed) : "",
          };
        } else if (c.name === "capabilities") {
          lib.capabilities = Object.fromEntries(Object.entries(c.props).map(([k, v]) => [k, v]));
        } else if (c.name === "host" && c.args[0]) {
          lib.host = {
            id: String(c.args[0]),
            ...(c.props.name ? { name: String(c.props.name) } : {}),
            ...(c.props.score !== undefined ? { score: Number(c.props.score) } : {}),
            ...(c.props.architecture !== undefined ? { architecture: Number(c.props.architecture) } : {}),
          };
        } else if (c.name === "takeaway" && c.args[0]) {
          lib.takeaway = String(c.args[0]);
        } else if (c.name === "caveat" && c.args[0]) {
          lib.caveats.push(String(c.args[0]));
        } else if (c.name === "superseded-by" && c.args[0]) {
          lib.supersededBy = String(c.args[0]);
        } else if (c.name === "collections") lib.collections = c.args;
        else if (c.name === "tags") lib.tags = c.args;
        else if (c.name === "featured") lib.featured = c.args[0] === true;
        else if (c.name === "icon") lib.icon = String(c.args[0] ?? "");
        else if (c.name === "demo") {
          const [label, url] = c.args.length >= 2 ? [c.args[0], c.args[1]] : ["Official Demo", c.args[0]];
          if (url) lib.demos.push({ label: String(label), url: String(url) });
        } else if (c.name === "example") {
          const [label, url] = c.args.length >= 2 ? [c.args[0], c.args[1]] : ["Example", c.args[0]];
          if (url) lib.examples.push({ label: String(label), url: String(url) });
        } else if (c.name === "screenshot") {
          const [label, url] = c.args.length >= 2 ? [c.args[0], c.args[1]] : [`${lib.name} screenshot`, c.args[0]];
          if (url) {
            const rawMode = String(c.props.mode ?? "").toLowerCase();
            const mode = rawMode === "light" || rawMode === "dark" ? rawMode : undefined;
            const theme = c.props.theme ? String(c.props.theme).trim() : undefined;
            const rawThemeName = c.props["theme-name"] ?? c.props.themeName;
            const themeName = rawThemeName ? String(rawThemeName).trim() : undefined;
            const rawSwatches = c.props.swatches ? String(c.props.swatches).split(/[,\s]+/).map((s) => s.trim()).filter((s) => /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)).slice(0, 3) : [];
            lib.screenshots.push({
              label: String(label),
              url: String(url),
              alt: String(c.props.alt ?? label ?? `${lib.name} screenshot`),
              ...(c.props.width ? { width: Number(c.props.width) } : {}),
              ...(c.props.height ? { height: Number(c.props.height) } : {}),
              ...(mode ? { mode } : {}),
              ...(theme ? { theme } : {}),
              ...(themeName ? { themeName } : {}),
              ...(rawSwatches.length ? { swatches: rawSwatches } : {}),
            });
          }
        } else if (c.name === "screenshot-capture") {
          lib.screenshotCapture = {
            ...(c.props.url ? { url: String(c.props.url) } : {}),
            ...(c.props.wait ? { wait: Number(c.props.wait) } : {}),
            ...(c.props.selector ? { selector: String(c.props.selector) } : {}),
            ...(c.props.mode ? { mode: String(c.props.mode) } : {}),
          };
        } else if (c.name === "related") {
          lib.related.push({
            id: String(c.args[0]),
            relation: String(c.props.relation ?? "alternative"),
            note: String(c.props.note ?? ""),
          });
        } else if (c.name === "demo-run") {
          const install = [];
          let run = c.props.run ?? "";
          for (const dc of c.children ?? []) {
            if (dc.name === "install" && dc.args[0]) install.push(String(dc.args[0]));
            else if (dc.name === "run" && dc.args[0]) run = String(dc.args[0]);
          }
          lib.demoRun = {
            kind: c.props.kind ?? "component",
            fetch: c.props.fetch ?? "git",
            repo: c.props.repo ?? "",
            ref: c.props.ref ?? "",
            dir: c.props.dir ?? "",
            install,
            run,
            serve: c.props.serve ?? "",
            open: c.props.open ?? "/",
          };
        } else throw new Error(`${lib.id}: unknown field ${c.name}`);
      }
      if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(lib.id)) throw new Error(`bad id ${lib.id}`);
      if (!lib.source && !lib.github && !lib.gitlab && !lib.forgejo) throw new Error(`${lib.id}: needs a registry or repo source`);
      libraries.push(lib);
    } else throw new Error(`unknown node ${n.name}`);
  }
  const ecoIds = new Set(ecosystems.map((e) => e.id));
  const colIds = new Set(collections.map((c) => c.id));
  const seen = new Set();
  for (const l of libraries) {
    if (seen.has(l.id)) throw new Error(`duplicate id ${l.id}`);
    seen.add(l.id);
    if (!ecoIds.has(l.ecosystem)) throw new Error(`${l.id}: unknown ecosystem ${l.ecosystem}`);
    for (const c of l.collections) if (!colIds.has(c)) throw new Error(`${l.id}: unknown collection ${c}`);
  }
  return { ecosystems, collections, publishers, libraries };
}

const AXIS_SPECS = {
  "gui-engine": [
    { key: "architecture", label: "Architecture", weight: 0.25, colorKey: "arch" },
    { key: "capabilities", label: "Graphics & Rendering", weight: 0.25, colorKey: "cap" },
    { key: "integration", label: "OS & Embedding", weight: 0.20, colorKey: "int" },
    { key: "coverage", label: "Widgets & Toolkit", weight: 0.15, colorKey: "cov" },
    { key: "maintenance", label: "Maintenance", weight: 0.15, colorKey: "mnt" },
  ],
  component: [
    { key: "architecture", label: "Architecture", weight: 0.25, colorKey: "arch" },
    { key: "capabilities", label: "Accessibility & UX", weight: 0.25, colorKey: "cap" },
    { key: "integration", label: "Theming & Escape", weight: 0.15, colorKey: "int" },
    { key: "coverage", label: "Components", weight: 0.20, colorKey: "cov" },
    { key: "maintenance", label: "Maintenance", weight: 0.15, colorKey: "mnt" },
  ],
  theme: [
    { key: "architecture", label: "Token System", weight: 0.25, colorKey: "arch" },
    { key: "capabilities", label: "Visual Craft", weight: 0.25, colorKey: "cap" },
    { key: "integration", label: "Host Coverage", weight: 0.20, colorKey: "int" },
    { key: "coverage", label: "Modes & Density", weight: 0.15, colorKey: "cov" },
    { key: "maintenance", label: "Sync & Maintenance", weight: 0.15, colorKey: "mnt" },
  ],
  default: [
    { key: "architecture", label: "Architecture", weight: 0.25, colorKey: "arch" },
    { key: "capabilities", label: "Capabilities", weight: 0.20, colorKey: "cap" },
    { key: "integration", label: "Integration", weight: 0.15, colorKey: "int" },
    { key: "coverage", label: "Completeness", weight: 0.25, colorKey: "cov" },
    { key: "maintenance", label: "Maintenance", weight: 0.15, colorKey: "mnt" },
  ],
};

const CAPABILITY_RULES = {
  "gui-engine": {
    vectors: {
      label: "Vectors",
      values: {
        "gpu-vector": { display: "GPU vector", status: "good" },
        "gpu-basic": {
          display: "Basic GPU",
          status: "mid",
          penalties: [{ axis: "capabilities", factor: 0.82, reason: "Basic GPU primitives lack full vector scene pipeline" }],
        },
        "raster-legacy": {
          display: "Legacy raster/GL",
          status: "bad",
          penalties: [
            { axis: "capabilities", factor: 0.52, reason: "Software/GDI or legacy GL rasterization lacks modern vector rendering" },
            { axis: "architecture", factor: 0.78, reason: "Widget tree coupled to legacy raster DrawBuf pipeline" },
          ],
        },
      },
    },
    chrome: {
      label: "Chrome",
      values: {
        "native-csd": { display: "Native CSD/DWM", status: "good" },
        "os-only": {
          display: "OS frame only",
          status: "warn",
          penalties: [{ axis: "integration", factor: 0.76, reason: "No custom caption-drag/snap/CSD window chrome path" }],
        },
      },
    },
    webview: {
      label: "WebView",
      values: {
        "native-host": { display: "Native host", status: "good" },
        none: {
          display: "No WebView host",
          status: "warn",
          penalties: [{ axis: "integration", factor: 0.78, reason: "Cannot embed native WebView or external child surfaces" }],
        },
      },
    },
    hidpi: {
      label: "HiDPI",
      values: {
        "per-monitor": { display: "Per-monitor", status: "good" },
        basic: {
          display: "Basic scaling",
          status: "mid",
          penalties: [{ axis: "capabilities", factor: 0.85, reason: "Limited multi-monitor DPI scaling and glyph sharpness" }],
        },
        broken: {
          display: "Blurry/broken",
          status: "bad",
          penalties: [{ axis: "capabilities", factor: 0.65, reason: "Severe HiDPI clipping or blurry raster scaling" }],
        },
      },
    },
    theming: {
      label: "Theming",
      values: {
        tokens: { display: "Design tokens", status: "good" },
        "css-like": {
          display: "CSS-like",
          status: "good",
          penalties: [{ axis: "architecture", factor: 0.95, reason: "Stylesheet theming adds minor coupling vs pure tokens" }],
        },
        "xml-static": {
          display: "Static XML",
          status: "warn",
          penalties: [{ axis: "architecture", factor: 0.78, reason: "Static XML theme resources resist modern token evolution" }],
        },
        hardcoded: {
          display: "Hardcoded",
          status: "bad",
          penalties: [{ axis: "architecture", factor: 0.68, reason: "Hardcoded widget styling blocks consistent theming" }],
        },
      },
    },
    a11y: {
      label: "A11y",
      values: {
        "native-tree": { display: "Native tree", status: "good" },
        partial: {
          display: "Partial",
          status: "mid",
          penalties: [{ axis: "integration", factor: 0.88, reason: "Incomplete OS accessibility tree coverage" }],
        },
        none: {
          display: "None",
          status: "bad",
          penalties: [{ axis: "integration", factor: 0.72, reason: "Missing platform accessibility bridge" }],
        },
      },
    },
  },
  component: {
    styling: {
      label: "Styling",
      values: {
        headless: { display: "Headless", status: "good" },
        "css-tokens": { display: "CSS tokens", status: "good" },
        utility: {
          display: "Utility classes",
          status: "good",
          penalties: [{ axis: "integration", factor: 0.96, reason: "Utility coupling slightly narrows drop-in escape hatches" }],
        },
        "css-in-js": {
          display: "CSS-in-JS runtime",
          status: "warn",
          penalties: [{ axis: "architecture", factor: 0.76, reason: "Runtime CSS-in-JS adds hydration and bundle overhead" }],
        },
        rigid: {
          display: "Rigid theme",
          status: "bad",
          penalties: [{ axis: "integration", factor: 0.72, reason: "Limited styling escape hatches require overrides" }],
        },
      },
    },
    ssr: {
      label: "SSR",
      values: {
        "first-class": { display: "First-class", status: "good" },
        "client-only": {
          display: "Client-only",
          status: "warn",
          penalties: [{ axis: "architecture", factor: 0.75, reason: "Client-only rendering lacks SSR/islands support" }],
        },
      },
    },
    a11y: {
      label: "A11y",
      values: {
        "full-aria": { display: "Full ARIA", status: "good" },
        partial: {
          display: "Partial",
          status: "warn",
          penalties: [{ axis: "capabilities", factor: 0.78, reason: "Incomplete ARIA semantics or keyboard navigation" }],
        },
        minimal: {
          display: "Minimal",
          status: "bad",
          penalties: [{ axis: "capabilities", factor: 0.55, reason: "Minimal accessibility support requires manual rework" }],
        },
      },
    },
    superseded: {
      label: "Lifecycle",
      values: {
        true: {
          display: "Superseded",
          status: "bad",
          penalties: [{ axis: "maintenance", factor: 0.65, reason: "Superseded by an official successor package" }],
        },
        false: { display: "Active line", status: "good" },
      },
    },
  },
  theme: {
    tokens: {
      label: "Tokens",
      values: {
        semantic: { display: "Semantic", status: "good" },
        flat: {
          display: "Flat palette",
          status: "warn",
          penalties: [{ axis: "architecture", factor: 0.72, reason: "Flat palette lacks semantic role/surface tokens" }],
        },
      },
    },
    modes: {
      label: "Modes",
      values: {
        "light+dark+hc": { display: "Light + Dark + HC", status: "good" },
        "light+dark": {
          display: "Light + Dark",
          status: "good",
          penalties: [{ axis: "coverage", factor: 0.94, reason: "No dedicated high-contrast mode" }],
        },
        single: {
          display: "Single mode",
          status: "warn",
          penalties: [{ axis: "coverage", factor: 0.65, reason: "Missing light/dark polarity pair" }],
        },
      },
    },
    contrast: {
      label: "Contrast",
      values: {
        "wcag-aaa": { display: "WCAG AAA", status: "good" },
        "wcag-aa": { display: "WCAG AA", status: "good" },
        unverified: {
          display: "Unverified",
          status: "mid",
          penalties: [{ axis: "capabilities", factor: 0.88, reason: "Contrast ratios not systematically verified" }],
        },
      },
    },
  },
};

const TIER_RANK = { solid: 5, rising: 4, niche: 3, legacy: 2, caution: 1 };
const round1 = (n) => Math.round(n * 10) / 10;
const clamp5 = (n) => Math.min(5, Math.max(0, Number.isFinite(n) ? n : 0));

function evalCapabilities(kind, caps, supersededFlag) {
  const rules = CAPABILITY_RULES[kind] ?? {};
  const merged = { ...(caps ?? {}) };
  if (supersededFlag && merged.superseded === undefined) merged.superseded = true;
  const capabilities = [];
  const modifiers = [];
  const multipliers = {};
  let superseded = Boolean(supersededFlag);
  for (const [key, rawVal] of Object.entries(merged)) {
    if (rawVal === undefined || rawVal === null || rawVal === "") continue;
    const value = String(rawVal);
    if (key === "superseded" && value === "true") superseded = true;
    const trait = rules[key];
    if (!trait) {
      capabilities.push({ key, label: key, value, display: value, status: "mid" });
      continue;
    }
    const rule = trait.values[value];
    if (!rule) {
      capabilities.push({ key, label: trait.label, value, display: value, status: "mid" });
      continue;
    }
    capabilities.push({ key, label: trait.label, value, display: rule.display, status: rule.status });
    for (const p of rule.penalties ?? []) {
      modifiers.push({ trait: trait.label, value: rule.display, axis: p.axis, factor: p.factor, reason: p.reason });
      multipliers[p.axis] = (multipliers[p.axis] ?? 1) * p.factor;
    }
  }
  for (const axis of Object.keys(multipliers)) {
    multipliers[axis] = Math.round(Math.min(1, Math.max(0.3, multipliers[axis])) * 100) / 100;
  }
  return { capabilities, modifiers, multipliers, superseded };
}

function areaRatioFor(axes, useRaw = false) {
  const n = axes.length;
  if (!n) return 0;
  const totalW = axes.reduce((s, a) => s + (a.weight > 0 ? a.weight : 1), 0) || 1;
  let ratio = 0;
  for (let i = 0; i < n; i++) {
    const a = axes[i];
    const b = axes[(i + 1) % n];
    const wa = (a.weight > 0 ? a.weight : 1) / totalW;
    const wb = (b.weight > 0 ? b.weight : 1) / totalW;
    const ra = clamp5(useRaw ? a.raw : a.score) / 5;
    const rb = clamp5(useRaw ? b.raw : b.score) / 5;
    ratio += ((wa + wb) / 2) * ra * rb;
  }
  return Math.min(1, Math.max(0, ratio));
}

function deriveTier(kind, overall, axes, superseded, host, manualTier) {
  const byKey = new Map(axes.map((a) => [a.key, a.score]));
  const arch = byKey.get("architecture") ?? overall;
  const cap = byKey.get("capabilities") ?? overall;
  const cov = byKey.get("coverage") ?? overall;
  const mnt = byKey.get("maintenance") ?? overall;
  const minAxis = axes.length ? Math.min(...axes.map((a) => a.score)) : overall;
  let derived = null;
  if (superseded) derived = "legacy";
  else if (mnt < 2.8) derived = "caution";
  else if (
    arch < 3.2 ||
    (kind === "gui-engine" && cap < 2.6) ||
    (host && (host.tier === "legacy" || host.overall < 2.8))
  ) {
    derived = "legacy";
  } else if (overall >= 4.2 && arch >= 4.0 && cov >= 4.0 && mnt >= 4.0 && minAxis >= 3.5) {
    derived = "solid";
  } else if (arch >= 4.2 && mnt >= 4.2 && overall >= 3.8) {
    derived = "rising";
  } else if (arch >= 3.4 && mnt >= 3.0) {
    derived = "niche";
  } else if (overall < 3.0) {
    derived = "legacy";
  }
  if (manualTier && derived && TIER_RANK[manualTier] < TIER_RANK[derived]) return manualTier;
  return derived;
}

function computeIntrinsicRating(curLib, kind) {
  const raw = curLib?.rating;
  if (!raw) return { overall: 0, json: null, superseded: false };
  const specs = AXIS_SPECS[kind] ?? AXIS_SPECS.default;
  const { capabilities, modifiers, multipliers, superseded } = evalCapabilities(
    kind,
    curLib.capabilities,
    Boolean(curLib.supersededBy || curLib.capabilities?.superseded === true),
  );
  const rawByKey = {
    architecture: Number(raw.architecture ?? raw.modernity ?? 0),
    capabilities: Number(raw.capabilities ?? raw.completeness ?? raw.modernity ?? 0),
    integration: Number(raw.integration ?? raw.modernity ?? raw.completeness ?? 0),
    coverage: Number(raw.coverage ?? raw.completeness ?? 0),
    maintenance: Number(raw.maintenance ?? 0),
  };
  if (Object.values(rawByKey).every((v) => v <= 0)) return { overall: 0, json: null, superseded };
  const axes = specs.map((spec) => {
    const r = round1(clamp5(rawByKey[spec.key] ?? 0));
    const multiplier = Math.round(Math.min(1, Math.max(0.3, multipliers[spec.key] ?? 1)) * 100) / 100;
    const score = round1(clamp5(r * multiplier));
    return { key: spec.key, label: spec.label, score, raw: r, multiplier, weight: spec.weight, colorKey: spec.colorKey };
  });
  const effRatio = areaRatioFor(axes, false);
  const areaPct = Math.round(effRatio * 100);
  const rawAreaPct = Math.round(areaRatioFor(axes, true) * 100);
  const intrinsic = round1(5 * Math.sqrt(effRatio));
  const byKey = new Map(axes.map((a) => [a.key, a.score]));
  const tier = deriveTier(kind, intrinsic, axes, superseded, null, raw.tier);
  return {
    overall: intrinsic,
    superseded,
    json: {
      overall: intrinsic,
      intrinsic,
      areaPct,
      rawAreaPct,
      tier,
      kind,
      scores: {
        completeness: byKey.get("coverage") ?? intrinsic,
        modernity: byKey.get("architecture") ?? intrinsic,
        maintenance: byKey.get("maintenance") ?? intrinsic,
        architecture: byKey.get("architecture") ?? intrinsic,
        capabilities: byKey.get("capabilities") ?? intrinsic,
        integration: byKey.get("integration") ?? intrinsic,
        coverage: byKey.get("coverage") ?? intrinsic,
      },
      axes,
      capabilities,
      modifiers,
      host: null,
      takeaway: curLib.takeaway ?? "",
      caveats: curLib.caveats ?? [],
      confidence: raw.confidence ?? "",
      reviewed: raw.reviewed ?? "",
    },
  };
}

function applyHostEnvelopes(libraries, curById) {
  const libById = new Map(libraries.map((l) => [l.id, l]));
  const resolved = new Set();
  const visiting = new Set();

  function resolveOne(lib) {
    if (!lib || resolved.has(lib.id) || visiting.has(lib.id)) return;
    visiting.add(lib.id);
    const cur = curById.get(lib.id);
    const hostSpec = cur?.host;
    if (hostSpec && lib.rating) {
      let hostInfo = null;
      const target = libById.get(hostSpec.id);
      if (target && target.rating) {
        resolveOne(target);
        hostInfo = {
          id: target.id,
          name: hostSpec.name ?? target.name,
          overall: target.rating.overall,
          architecture: target.rating.scores?.architecture ?? target.rating.overall,
          areaPct: target.rating.areaPct,
          tier: target.rating.tier ?? null,
          inCatalog: true,
        };
      } else if (hostSpec.score !== undefined && Number.isFinite(hostSpec.score)) {
        hostInfo = {
          id: hostSpec.id,
          name: hostSpec.name ?? hostSpec.id,
          overall: round1(clamp5(hostSpec.score)),
          ...(hostSpec.architecture !== undefined ? { architecture: round1(clamp5(hostSpec.architecture)) } : {}),
          tier: null,
          inCatalog: false,
        };
      }
      if (hostInfo) {
        const factor = Math.pow(Math.min(5, Math.max(0.5, hostInfo.overall)) / 5, 0.75);
        const overall = round1(Math.min(lib.rating.intrinsic, lib.rating.intrinsic * factor));
        const host = {
          id: hostInfo.id,
          name: hostInfo.name,
          overall: hostInfo.overall,
          ...(hostInfo.architecture !== undefined ? { architecture: hostInfo.architecture } : {}),
          ...(hostInfo.areaPct !== undefined ? { areaPct: hostInfo.areaPct } : {}),
          tier: hostInfo.tier,
          factor: Math.round(factor * 1000) / 1000,
          inCatalog: hostInfo.inCatalog,
        };
        const superseded = Boolean(cur?.supersededBy || cur?.capabilities?.superseded === true);
        const tier = deriveTier(lib.kind, overall, lib.rating.axes, superseded, host, cur?.rating?.tier ?? null);
        lib.rating.overall = overall;
        lib.rating.host = host;
        lib.rating.tier = tier;
        lib.ratingOverall = overall;
      }
    }
    visiting.delete(lib.id);
    resolved.add(lib.id);
  }

  for (const lib of libraries) resolveOne(lib);
}

function buildCardThumbEntryFromShot(shot, name) {
  if (!shot) return null;
  if (shot.thumbUrl) {
    const v = shot.thumbHash ? `?v=${shot.thumbHash}` : "";
    const variants = Array.isArray(shot.thumbVariants)
      ? shot.thumbVariants
          .filter((t) => t?.staticPath && t?.width && t?.height)
          .map((t) => ({
            url: `${t.staticPath}${t.hash ? `?v=${t.hash}` : ""}`,
            width: Number(t.width),
            height: Number(t.height),
          }))
      : [];
    return {
      url: `${shot.thumbUrl}${v}`,
      staticPath: String(shot.thumbUrl),
      width: Number(shot.thumbWidth) || 640,
      height: Number(shot.thumbHeight) || 400,
      alt: String(shot.alt ?? shot.label ?? `${name} screenshot preview`),
      sourceUrl: String(shot.sourceUrl ?? shot.url ?? ""),
      sourceHash: String(shot.thumbHash ?? ""),
      ...(variants.length ? { variants } : {}),
    };
  }
  if (shot.url) {
    return {
      url: String(shot.url),
      staticPath: String(shot.url).startsWith("/") ? String(shot.url) : "",
      width: Number(shot.width) || 640,
      height: Number(shot.height) || 400,
      alt: String(shot.alt ?? shot.label ?? `${name} screenshot preview`),
      sourceUrl: String(shot.sourceUrl ?? shot.url ?? ""),
      sourceHash: "",
    };
  }
  return null;
}

function buildCardThumb(libId, captured, curatedScreenshots, name) {
  const lightIdx = (() => {
    const iLight = captured.findIndex((s) => s?.mode === "light");
    if (iLight >= 0) return iLight;
    const iNonDark = captured.findIndex((s) => s?.mode !== "dark");
    return iNonDark >= 0 ? iNonDark : 0;
  })();
  const firstCap = captured[lightIdx];
  const darkIdx = (() => {
    if (firstCap?.theme) {
      const sameTheme = captured.findIndex((s, i) => i !== lightIdx && s?.mode === "dark" && s?.theme === firstCap.theme);
      if (sameTheme >= 0) return sameTheme;
    }
    return captured.findIndex((s, i) => i !== lightIdx && s?.mode === "dark");
  })();
  const darkCap = darkIdx >= 0 ? captured[darkIdx] : null;

  let darkThumb = null;
  if (darkCap?.url && String(darkCap.url).startsWith("/")) {
    try {
      const ensuredDark = ensureCardThumb(libId, darkCap, { appDir, prefix: "card-thumb-dark", manifestIndex: darkIdx });
      if (ensuredDark) {
        darkThumb = {
          url: ensuredDark.url,
          width: ensuredDark.width,
          height: ensuredDark.height,
          alt: String(darkCap.alt ?? darkCap.label ?? `${name} dark screenshot preview`),
          ...(ensuredDark.variants?.length
            ? { variants: ensuredDark.variants.map(({ url, width, height }) => ({ url, width, height })) }
            : {}),
        };
      }
    } catch (err) {
      console.warn(`warn  ${libId.padEnd(26)} auto dark thumb skipped: ${err.message}`);
    }
  }
  if (!darkThumb && darkCap) {
    const fallbackDark = buildCardThumbEntryFromShot(darkCap, name);
    if (fallbackDark) {
      darkThumb = {
        url: fallbackDark.url,
        width: fallbackDark.width,
        height: fallbackDark.height,
        alt: fallbackDark.alt,
        ...(fallbackDark.variants?.length ? { variants: fallbackDark.variants } : {}),
      };
    }
  }

  if (firstCap?.url && String(firstCap.url).startsWith("/")) {
    try {
      const ensured = ensureCardThumb(libId, firstCap, { appDir, prefix: "card-thumb", manifestIndex: lightIdx });
      if (ensured) {
        return {
          url: ensured.url,
          staticPath: ensured.staticPath,
          width: ensured.width,
          height: ensured.height,
          alt: String(firstCap.alt ?? firstCap.label ?? `${name} screenshot preview`),
          sourceUrl: ensured.sourceUrl,
          sourceHash: ensured.sourceHash,
          variants: (ensured.variants ?? []).map(({ url, width, height }) => ({ url, width, height })),
          ...(darkThumb ? { dark: darkThumb } : {}),
        };
      }
    } catch (err) {
      console.warn(`warn  ${libId.padEnd(26)} auto thumb skipped: ${err.message}`);
    }
  }
  const primary = buildCardThumbEntryFromShot(firstCap || curatedScreenshots?.[0], name);
  if (!primary) return null;
  return darkThumb ? { ...primary, dark: darkThumb } : primary;
}

function inferPublisherId(curLib, repoUrl) {
  if (curLib.publisherId) return curLib.publisherId;
  const m = /github\.com[/:]([^/]+)\//i.exec(repoUrl || curLib.github || "");
  return m ? m[1].toLowerCase() : "";
}

function mergePublishers(curPublishers, libraries) {
  const byId = new Map();
  for (const p of curPublishers ?? []) {
    byId.set(p.id.toLowerCase(), { ...p });
  }
  for (const l of libraries) {
    const pid = (l.publisherId || "").toLowerCase();
    if (!pid || byId.has(pid)) continue;
    const m = /github\.com[/:]([^/]+)\//i.exec(l.repo || "");
    const owner = m ? m[1] : pid;
    byId.set(pid, {
      id: pid,
      name: owner,
      url: `https://github.com/${owner}`,
      iconSourceKind: "github-avatar",
      iconSourceUrl: `https://github.com/${owner}.png?size=128`,
      iconResolvedUrl: `https://github.com/${owner}.png?size=128`,
      identityPin: null,
    });
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function loadCapturedScreenshots(libId) {
  const manifestPath = join(publicShotsDir, libId, "manifest.json");
  if (!existsSync(manifestPath)) return [];
  try {
    const raw = JSON.parse(readFileSync(manifestPath, "utf8"));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function loadMirroredIcons() {
  if (!existsSync(publicIconsManifest)) return {};
  try {
    const raw = JSON.parse(readFileSync(publicIconsManifest, "utf8"));
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function sanitizeSwatches(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => String(c ?? "").trim())
    .filter((c) => /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(c))
    .slice(0, 3);
}

function normalizeShotEntry(s) {
  const mode = s?.mode === "light" || s?.mode === "dark" ? s.mode : undefined;
  const theme = s?.theme ? String(s.theme).trim() : undefined;
  const themeName = s?.themeName ? String(s.themeName).trim() : undefined;
  const swatches = sanitizeSwatches(s?.swatches);
  return {
    label: String(s.label ?? ""),
    url: String(s.url),
    ...(s.width ? { width: Number(s.width) } : {}),
    ...(s.height ? { height: Number(s.height) } : {}),
    alt: String(s.alt ?? s.label ?? ""),
    ...(mode ? { mode } : {}),
    ...(theme ? { theme } : {}),
    ...(themeName ? { themeName } : {}),
    ...(swatches.length ? { swatches } : {}),
  };
}

function mergeScreenshots(curated, captured) {
  // Prefer local mirrored/captured screenshots over raw external URLs with the same sourceUrl.
  const mirroredSources = new Set(captured.map((s) => s.sourceUrl).filter(Boolean));
  const out = [];
  const seenUrls = new Set();
  for (const s of captured) {
    if (!s?.url || seenUrls.has(s.url)) continue;
    seenUrls.add(s.url);
    out.push(normalizeShotEntry(s));
  }
  for (const s of curated ?? []) {
    if (!s?.url || seenUrls.has(s.url) || mirroredSources.has(s.url)) continue;
    seenUrls.add(s.url);
    out.push(normalizeShotEntry(s));
  }
  return out;
}

// ---------- fetch helpers ----------
let ghToken = process.env.GITHUB_TOKEN;
if (!ghToken && !offline) {
  try {
    ghToken = execFileSync("gh", ["auth", "token"], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true }).toString().trim();
  } catch {
    ghToken = undefined;
  }
}
const UA = { "User-Agent": "packagehub-library-store-seed (+https://github.com/dev-centr/packagehub)" };

async function getJson(url, headers = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { ...UA, ...headers } });
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if (attempt >= 3) throw new Error(`${res.status} for ${url}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}
const gh = (path) =>
  getJson(`https://api.github.com/${path}`, {
    Accept: "application/vnd.github+json",
    ...(ghToken ? { Authorization: `Bearer ${ghToken}` } : {}),
  });

async function ghRaw(path) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.github.com/${path}`, {
      headers: {
        ...UA,
        Accept: "application/vnd.github.raw",
        ...(ghToken ? { Authorization: `Bearer ${ghToken}` } : {}),
      },
    });
    if (res.ok) return res.text();
    if (res.status === 404) return null;
    if (attempt >= 3) throw new Error(`${res.status} for raw ${path}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

// ---------- README i18n discovery (mirrors src/readme-i18n.ts) ----------
const README_EXTENSIONS = ["md", "markdown", "adoc", "asciidoc", "cmk", "rst", "txt"];
const EXT_TO_FORMAT = { md: "md", markdown: "md", adoc: "adoc", asciidoc: "adoc", cmk: "cmk", rst: "rst", txt: "txt" };
const ISO_639_1 = new Set([
  "aa","ab","ae","af","ak","am","an","ar","as","av","ay","az",
  "ba","be","bg","bh","bi","bm","bn","bo","br","bs",
  "ca","ce","ch","co","cr","cs","cu","cv","cy",
  "da","de","dv","dz","ee","el","en","eo","es","et","eu",
  "fa","ff","fi","fj","fo","fr","fy","ga","gd","gl","gn","gu","gv",
  "ha","he","hi","ho","hr","ht","hu","hy","hz",
  "ia","id","ie","ig","ii","ik","io","is","it","iu","ja","jv",
  "ka","kg","ki","kj","kk","kl","km","kn","ko","ks","ku","kv","kw","ky",
  "la","lb","lg","li","ln","lo","lt","lu","lv",
  "mg","mh","mi","mk","ml","mn","mr","ms","mt","my",
  "na","nb","nd","ne","ng","nl","nn","no","nr","nv","ny",
  "oc","oj","om","or","os","pa","pi","pl","ps","pt","qu",
  "rm","rn","ro","ru","rw",
  "sa","sc","sd","se","sg","si","sk","sl","sm","sn","so","sq","sr","ss","st","su","sv","sw",
  "ta","te","tg","th","ti","tk","tl","tn","to","tr","ts","tt","tw","ty",
  "ug","uk","ur","uz","ve","vi","vo","wa","wo","xh","yi","yo","za","zh","zu",
]);
const ISO_639_3 = new Set(["ast","ceb","ckb","fil","haw","jbo","kab","kok","mai","mni","nds","pap","scn","tok","wuu","yue"]);
const RTL_PRIMARY = new Set(["ar","ckb","dv","fa","he","iw","ps","sd","ug","ur","yi"]);
const RTL_SCRIPTS = new Set(["Arab","Hebr","Syrc","Thaa"]);
// Full ENDONYMS map synced with src/readme-i18n.ts.
const ENDONYMS = {
  af: "Afrikaans",
  ar: "العربية",
  ast: "Asturianu",
  bg: "Български",
  bn: "বাংলা",
  ca: "Català",
  ceb: "Cebuano",
  ckb: "کوردیی ناوەندی",
  cs: "Čeština",
  cy: "Cymraeg",
  da: "Dansk",
  de: "Deutsch",
  el: "Ελληνικά",
  en: "English",
  "en-GB": "English (UK)",
  "en-US": "English (US)",
  es: "Español",
  "es-419": "Español (Latinoamérica)",
  et: "Eesti",
  eu: "Euskara",
  fa: "فارسی",
  fi: "Suomi",
  fil: "Filipino",
  fr: "Français",
  ga: "Gaeilge",
  gl: "Galego",
  he: "עברית",
  hi: "हिन्दी",
  hr: "Hrvatski",
  hu: "Magyar",
  id: "Bahasa Indonesia",
  is: "Íslenska",
  it: "Italiano",
  ja: "日本語",
  ko: "한국어",
  lt: "Lietuvių",
  lv: "Latviešu",
  ms: "Bahasa Melayu",
  nb: "Norsk bokmål",
  nds: "Plattdüütsch",
  nl: "Nederlands",
  no: "Norsk",
  pl: "Polski",
  pt: "Português",
  "pt-BR": "Português (Brasil)",
  "pt-PT": "Português (Portugal)",
  ro: "Română",
  ru: "Русский",
  sk: "Slovenčina",
  sl: "Slovenščina",
  sr: "Српски",
  sv: "Svenska",
  sw: "Kiswahili",
  ta: "தமிழ்",
  te: "తెలుగు",
  th: "ไทย",
  tr: "Türkçe",
  uk: "Українська",
  ur: "اردو",
  vi: "Tiếng Việt",
  wuu: "吴语",
  yue: "粵語",
  zh: "中文",
  "zh-CN": "简体中文",
  "zh-HK": "繁體中文 (香港)",
  "zh-Hans": "简体中文",
  "zh-Hans-CN": "简体中文",
  "zh-Hant": "繁體中文",
  "zh-Hant-TW": "繁體中文",
  "zh-TW": "繁體中文",
};
const MAX_README_BYTES = 256 * 1024;
const MAX_README_VARIANTS = 30;

function normalizeLocale(raw) {
  const m = /^([a-zA-Z]{2,3})(?:-([a-zA-Z]{4}))?(?:-([a-zA-Z]{2}|[0-9]{3}))?$/.exec(String(raw ?? "").trim());
  if (!m) return null;
  const lang = m[1].toLowerCase();
  if (lang.length === 2 ? !ISO_639_1.has(lang) : !ISO_639_3.has(lang)) return null;
  const script = m[2] ? m[2][0].toUpperCase() + m[2].slice(1).toLowerCase() : "";
  const region = m[3] ? (/^[0-9]+$/.test(m[3]) ? m[3] : m[3].toUpperCase()) : "";
  return [lang, script, region].filter(Boolean).join("-");
}

function isRtlLocale(locale) {
  if (!locale) return false;
  const parts = locale.split("-");
  if (RTL_PRIMARY.has(parts[0].toLowerCase())) return true;
  return parts.slice(1).some((p) => p.length === 4 && RTL_SCRIPTS.has(p[0].toUpperCase() + p.slice(1).toLowerCase()));
}

function parseReadmeName(fileName, fromRoot) {
  const lastDot = fileName.lastIndexOf(".");
  if (lastDot <= 0 || lastDot + 1 >= fileName.length) return null;
  const ext = fileName.slice(lastDot + 1).toLowerCase();
  const priority = README_EXTENSIONS.indexOf(ext);
  if (priority < 0) return null;
  const stem = fileName.slice(0, lastDot);
  if (stem.toLowerCase() === "readme") {
    if (!fromRoot) return null;
    return { isDefault: true, locale: "", ext, format: EXT_TO_FORMAT[ext], priority };
  }
  const firstDot = stem.indexOf(".");
  if (firstDot <= 0 || firstDot + 1 >= stem.length) return null;
  if (stem.slice(0, firstDot).toLowerCase() !== "readme") return null;
  const rawLocale = stem.slice(firstDot + 1);
  if (rawLocale.includes(".")) return null;
  const locale = normalizeLocale(rawLocale);
  if (!locale) return null;
  return { isDefault: false, locale, ext, format: EXT_TO_FORMAT[ext], priority };
}

function detectDeclaredLocale(content, format) {
  for (const raw of content.split(/\r?\n/).slice(0, 25)) {
    const line = raw.trim();
    const htmlMatch = /^<!--\s*readme-locale\s*:\s*([a-zA-Z0-9-]+)\s*-->$/i.exec(line);
    if (htmlMatch) {
      const n = normalizeLocale(htmlMatch[1]);
      if (n) return n;
    }
    if (format === "adoc") {
      const a = /^:lang:\s*(\S+)\s*$/i.exec(line) || /^\/\/\s*readme-locale\s*:\s*(\S+)\s*$/i.exec(line);
      if (a) {
        const n = normalizeLocale(a[1]);
        if (n) return n;
      }
    }
  }
  return "";
}

// ---------- multi-forge URL resolution & README image indexing (mirrors src/readme-render.ts + src/media.ts) ----------
function imageHash(url) {
  return createHash("sha256").update(url).digest("hex").slice(0, 24);
}

function detectForge(repoUrl) {
  if (!repoUrl) return "generic";
  try {
    const u = new URL(repoUrl);
    const h = u.hostname.toLowerCase();
    if (h === "github.com" || h === "www.github.com") return "github";
    if (h === "gitlab.com" || h === "invent.kde.org" || /^gitlab\./i.test(h)) return "gitlab";
    if (h === "codeberg.org" || h === "git.samerion.com") return "codeberg";
    if (h === "bitbucket.org" || h === "www.bitbucket.org") return "bitbucket";
  } catch {}
  return "generic";
}

function rewriteBlobToRaw(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (host === "github.com" || host === "www.github.com") {
      const m = /^\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+)$/.exec(parsed.pathname);
      if (m) {
        const out = new URL(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`);
        return out.toString();
      }
    }
    if (parsed.pathname.includes("/-/blob/")) {
      parsed.pathname = parsed.pathname.replace("/-/blob/", "/-/raw/");
      return parsed.toString();
    }
    if (parsed.pathname.includes("/src/branch/")) {
      parsed.pathname = parsed.pathname.replace("/src/branch/", "/raw/branch/");
      return parsed.toString();
    }
    if (host === "bitbucket.org" || host === "www.bitbucket.org") {
      const m = /^\/([^/]+)\/([^/]+)\/src\/(.+)$/.exec(parsed.pathname);
      if (m) {
        parsed.pathname = `/${m[1]}/${m[2]}/raw/${m[3]}`;
        return parsed.toString();
      }
    }
  } catch {}
  return rawUrl;
}

function resolveRawImageUrl(rawUrl, readmePath, repoUrl, defaultBranch) {
  const clean = String(rawUrl ?? "").trim().replace(/#gh-(?:dark|light)-mode-only$/i, "");
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) {
    try {
      const parsed = new URL(clean);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return rewriteBlobToRaw(parsed.toString());
    } catch {
      return null;
    }
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(clean) || clean.startsWith("//")) return null;
  if (!repoUrl) return null;
  const forge = detectForge(repoUrl);
  let parsedRepo;
  try {
    parsedRepo = new URL(repoUrl);
  } catch {
    return null;
  }
  const repoPath = parsedRepo.pathname.replace(/\.git$/i, "").replace(/\/+$/, "").replace(/^\/+/, "");
  const branch = encodeURIComponent(defaultBranch || "main");
  const cleanReadme = readmePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const slash = cleanReadme.lastIndexOf("/");
  const baseDir = slash >= 0 ? cleanReadme.slice(0, slash + 1) : "";
  let origin;
  let prefix;
  if (forge === "github") {
    const parts = repoPath.split("/");
    if (parts.length < 2) return null;
    origin = "https://raw.githubusercontent.com";
    prefix = `/${parts[0]}/${parts[1]}/${branch}/`;
  } else if (forge === "gitlab") {
    origin = parsedRepo.origin;
    prefix = `/${repoPath}/-/raw/${branch}/`;
  } else if (forge === "codeberg") {
    origin = parsedRepo.origin;
    prefix = `/${repoPath}/raw/branch/${branch}/`;
  } else if (forge === "bitbucket") {
    origin = "https://bitbucket.org";
    prefix = `/${repoPath}/raw/${branch}/`;
  } else {
    return null;
  }
  const base = clean.startsWith("/") ? `${origin}${prefix}` : `${origin}${prefix}${baseDir}`;
  try {
    const resolved = new URL(clean.replace(/^\/+/, ""), base);
    return resolved.origin === origin ? resolved.toString() : null;
  } catch {
    return null;
  }
}

function extractImagesFromContent(content, readmePath, repoUrl, defaultBranch) {
  const urls = new Set();
  const add = (raw) => {
    const resolved = resolveRawImageUrl(raw, readmePath, repoUrl, defaultBranch);
    if (resolved) urls.add(resolved);
  };
  // Strip fenced code blocks to avoid indexing example markdown inside code samples.
  const stripped = String(content ?? "").replace(/(`{3,}|~{3,})[\s\S]*?\1/g, "");
  // Markdown images: ![alt](url "title")
  for (const m of stripped.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) add(m[1]);
  // HTML <img src="...">
  for (const m of stripped.matchAll(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)) add(m[1] || m[2] || m[3]);
  // HTML <source srcset="...">
  for (const m of stripped.matchAll(/<source\b[^>]*\bsrcset\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)) {
    const raw = m[1] || m[2] || m[3] || "";
    for (const part of raw.split(/,(?=\s|$)/)) {
      const u = part.trim().split(/\s+/)[0];
      if (u) add(u);
    }
  }
  // AsciiDoc image::path[] and image:path[]
  for (const m of stripped.matchAll(/image::?([^:\[\s][^\[\s]*)\[/g)) add(m[1]);
  return [...urls];
}

function collectCatalogReadmeImages(libraries) {
  const map = new Map();
  for (const lib of libraries) {
    const branch = lib.facts?.defaultBranch || "main";
    for (const r of lib.readmes ?? []) {
      for (const u of extractImagesFromContent(r.content, r.path, lib.repo, branch)) {
        const h = imageHash(u);
        if (!map.has(h)) map.set(h, u);
      }
    }
  }
  return [...map.entries()].map(([hash, url]) => ({ hash, url }));
}

async function readGithubReadmes(full, defaultBranch) {
  const rootEntries = await gh(`repos/${full}/contents`);
  if (!Array.isArray(rootEntries)) return [];
  const candidates = new Map();
  let defaultCand = null;
  let readmeDir = null;

  for (const e of rootEntries) {
    if (e.type === "dir" && e.name.toLowerCase() === "readme") {
      if (!readmeDir || e.name === "readme") readmeDir = e.name;
      continue;
    }
    if (e.type !== "file" || (e.size ?? 0) > MAX_README_BYTES) continue;
    const parsed = parseReadmeName(e.name, true);
    if (!parsed) continue;
    const item = { ...parsed, path: e.name, fromRoot: true, sha: e.sha, htmlUrl: e.html_url || `https://github.com/${full}/blob/${defaultBranch}/${e.name}` };
    if (parsed.isDefault) {
      if (!defaultCand || parsed.priority < defaultCand.priority) defaultCand = item;
    } else {
      const k = parsed.locale.toLowerCase();
      const prev = candidates.get(k);
      if (!prev || parsed.priority < prev.priority) candidates.set(k, item);
    }
  }

  if (readmeDir) {
    const subEntries = await gh(`repos/${full}/contents/${encodeURIComponent(readmeDir)}`);
    if (Array.isArray(subEntries)) {
      for (const e of subEntries) {
        if (e.type !== "file" || (e.size ?? 0) > MAX_README_BYTES) continue;
        const parsed = parseReadmeName(e.name, false);
        if (!parsed || parsed.isDefault) continue;
        const k = parsed.locale.toLowerCase();
        const prev = candidates.get(k);
        if (prev && (prev.fromRoot || parsed.priority >= prev.priority)) continue;
        const rel = `${readmeDir}/${e.name}`;
        candidates.set(k, { ...parsed, path: rel, fromRoot: false, sha: e.sha, htmlUrl: e.html_url || `https://github.com/${full}/blob/${defaultBranch}/${rel}` });
      }
    }
  }

  const chosen = [];
  if (defaultCand) chosen.push(defaultCand);
  const locs = [...candidates.values()].sort((a, b) => a.locale.toLowerCase().localeCompare(b.locale.toLowerCase()));
  chosen.push(...locs.slice(0, MAX_README_VARIANTS - chosen.length));

  const out = [];
  for (const c of chosen) {
    const content = await ghRaw(`repos/${full}/contents/${c.path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(defaultBranch)}`);
    if (content === null || Buffer.byteLength(content, "utf8") > MAX_README_BYTES) continue;
    const declaredLocale = c.isDefault ? detectDeclaredLocale(content, c.format) : "";
    const eff = c.locale || declaredLocale;
    const endonym = eff ? (ENDONYMS[eff] ?? eff) : "";
    out.push({
      locale: c.locale,
      declaredLocale,
      isDefault: c.isDefault,
      path: c.path,
      format: c.format,
      displayName: c.isDefault ? (endonym ? `${endonym} (Default)` : "Default") : endonym,
      rtl: isRtlLocale(eff),
      sourceUrl: c.htmlUrl,
      content,
    });
  }
  return out;
}

function semverKey(v) {
  const m = /^v?(\d+)\.(\d+)(?:\.(\d+))?/.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)] : [-1, -1, -1];
}
function cmpDesc(a, b) {
  const x = semverKey(a), y = semverKey(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i];
  return 0;
}
const stable = (v) => /^v?\d+\.\d+(\.\d+)?$/.test(v);
function githubFrom(url) {
  const m = /github\.com[/:]([^/]+)\/([^/#?]+?)(?:\.git)?(?:[/#?].*)?$/.exec(url ?? "");
  return m ? `${m[1]}/${m[2]}` : undefined;
}
function cleanLicense(v) {
  if (!v) return "";
  if (typeof v === "object") v = v.type ?? v.spdx_id ?? "";
  v = String(v).trim();
  return ["NOASSERTION", "UNLICENSED", "SEE LICENSE IN LICENSE", "OTHER"].includes(v) ? "" : v;
}
const PUB_LICENSES = { mit: "MIT", "bsd-3-clause": "BSD-3-Clause", "bsd-2-clause": "BSD-2-Clause", "apache-2.0": "Apache-2.0", "mpl-2.0": "MPL-2.0", "lgpl-3.0": "LGPL-3.0", "gpl-3.0": "GPL-3.0", "bsl-1.0": "BSL-1.0", isc: "ISC", "ofl-1.1": "OFL-1.1" };
const OSS_SPDX = new Set([
  "MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "BSL-1.0", "ISC", "MPL-2.0",
  "LGPL-2.0-only", "LGPL-2.0-or-later", "LGPL-2.1-only", "LGPL-2.1-or-later",
  "LGPL-3.0-only", "LGPL-3.0-or-later", "LGPL-3.0",
  "GPL-2.0-only", "GPL-2.0-or-later", "GPL-3.0-only", "GPL-3.0-or-later", "GPL-3.0",
  "AGPL-3.0-only", "AGPL-3.0-or-later", "Zlib", "Unlicense", "CC0-1.0", "0BSD",
  "EUPL-1.2", "Artistic-2.0", "EPL-2.0", "OFL-1.1",
]);
function isOssLicense(license) {
  if (!license) return false;
  const parts = String(license).split(/\s+(?:AND|OR)\s+/i).map((p) => p.trim().replace(/^\(|\)$/g, "")).filter(Boolean);
  return parts.length > 0 && parts.every((p) => OSS_SPDX.has(p));
}
function withOssTag(tags, license) {
  const list = Array.isArray(tags) ? [...tags] : [];
  if (isOssLicense(license) && !list.includes("oss")) list.push("oss");
  return list;
}
const isoDate = (d) => (d ? new Date(/Z|[+-]\d\d:?\d\d$/.test(d) ? d : d + "Z").toISOString() : "");

// ---------- per-source readers ----------
async function readNpm(name) {
  const enc = name.replace("/", "%2f");
  const latest = await getJson(`https://registry.npmjs.org/${enc}/latest`);
  if (!latest) throw new Error(`npm package ${name} not found`);
  const abbrev = await getJson(`https://registry.npmjs.org/${enc}`, { Accept: "application/vnd.npm.install-v1+json" });
  const search = await getJson(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(name)}&size=5`);
  const hit = (search?.objects ?? []).find((o) => o.package?.name === name && o.package?.version === latest.version);
  const published = hit?.package?.date ? isoDate(hit.package.date) : "";
  const versions = Object.keys(abbrev?.versions ?? {})
    .filter(stable)
    .sort(cmpDesc)
    .slice(0, MAX_VERSIONS)
    .map((v) => ({ version: v, download: abbrev.versions[v].dist?.tarball }));
  if (!versions.find((v) => v.version === latest.version)) versions.unshift({ version: latest.version, download: latest.dist?.tarball });
  const repo = typeof latest.repository === "string" ? latest.repository : latest.repository?.url;
  return {
    registry: { registry: "npm", name, url: `https://www.npmjs.com/package/${name}` },
    summary: latest.description ?? "",
    license: cleanLicense(latest.license),
    homepage: latest.homepage ?? "",
    github: githubFrom(repo),
    latestVersion: latest.version,
    latestPublishedAt: published,
    versions: versions.map((v) => (v.version === latest.version && published ? { ...v, publishedAt: published } : v)),
    download: { url: latest.dist?.tarball, kind: "registry-tarball", label: `Download ${latest.version} (.tgz)` },
    install: [
      { manager: "npm", command: `npm install ${name}` },
      { manager: "pnpm", command: `pnpm add ${name}` },
      { manager: "yarn", command: `yarn add ${name}` },
      { manager: "bun", command: `bun add ${name}` },
    ],
    source: "npm",
  };
}

async function readPub(name) {
  const pkg = await getJson(`https://pub.dev/api/packages/${name}`);
  if (!pkg) throw new Error(`pub package ${name} not found`);
  const score = await getJson(`https://pub.dev/api/packages/${name}/score`);
  const lics = (score?.tags ?? [])
    .filter((t) => t.startsWith("license:") && !["license:fsf-libre", "license:osi-approved", "license:unknown"].includes(t))
    .map((t) => t.slice("license:".length))
    .map((l) => PUB_LICENSES[l] ?? l.toUpperCase());
  const spec = pkg.latest.pubspec;
  const versions = (pkg.versions ?? [])
    .filter((v) => stable(v.version))
    .sort((a, b) => cmpDesc(a.version, b.version))
    .slice(0, MAX_VERSIONS)
    .map((v) => ({ version: v.version, publishedAt: isoDate(v.published), download: v.archive_url }));
  return {
    registry: { registry: "pub.dev", name, url: `https://pub.dev/packages/${name}` },
    summary: spec.description ?? "",
    license: lics.join(" AND "),
    homepage: spec.homepage ?? "",
    github: githubFrom(spec.repository) ?? githubFrom(spec.homepage),
    latestVersion: pkg.latest.version,
    latestPublishedAt: isoDate(pkg.latest.published),
    versions,
    download: { url: pkg.latest.archive_url, kind: "registry-archive", label: `Download ${pkg.latest.version} (.tar.gz)` },
    install: [
      { manager: "flutter", command: `flutter pub add ${name}` },
      { manager: "pubspec.yaml", command: `dependencies:\n  ${name}: ^${pkg.latest.version}` },
    ],
    source: "pub.dev",
  };
}

async function readDub(name) {
  const info = await getJson(`https://code.dlang.org/api/packages/${name}/info`);
  if (!info) throw new Error(`DUB package ${name} not found`);
  const all = (info.versions ?? []).filter((v) => stable(v.version)).sort((a, b) => cmpDesc(a.version, b.version));
  const top = all[0];
  if (!top) throw new Error(`DUB package ${name} has no release versions`);
  const desc = top.info ?? top;
  const repo = info.repository ?? {};
  const github = repo.kind === "github" && repo.owner && repo.project ? `${repo.owner}/${repo.project}` : undefined;
  const zip = (v) => `https://code.dlang.org/packages/${name}/${v}.zip`;
  return {
    registry: { registry: "DUB", name, url: `https://code.dlang.org/packages/${name}` },
    summary: desc.description ?? "",
    license: cleanLicense(desc.license),
    homepage: desc.homepage ?? "",
    github,
    latestVersion: top.version,
    latestPublishedAt: isoDate(top.date),
    versions: all.slice(0, MAX_VERSIONS).map((v) => ({ version: v.version, publishedAt: isoDate(v.date) || undefined, download: zip(v.version) })),
    download: { url: zip(top.version), kind: "registry-archive", label: `Download ${top.version} (.zip)` },
    install: [
      { manager: "dub", command: `dub add ${name}` },
      { manager: "dub.sdl", command: `dependency "${name}" version="~>${top.version}"` },
      { manager: "dub.json", command: `"dependencies": { "${name}": "~>${top.version}" }` },
    ],
    source: "DUB",
  };
}

async function readGithubRepo(full) {
  const repo = await gh(`repos/${full}`);
  if (!repo) throw new Error(`GitHub repo ${full} not found`);
  return {
    full: repo.full_name,
    url: repo.html_url,
    description: repo.description ?? "",
    license: cleanLicense(repo.license?.spdx_id),
    homepage: repo.homepage ?? "",
    defaultBranch: repo.default_branch ?? "main",
    archived: repo.archived,
  };
}

async function readGithubReleases(full) {
  const releases = ((await gh(`repos/${full}/releases?per_page=30`)) ?? []).filter((r) => !r.draft && !r.prerelease && stable(r.tag_name));
  let tags;
  if (releases.length) {
    tags = releases.map((r) => ({ tag: r.tag_name, publishedAt: r.published_at }));
  } else {
    const raw = ((await gh(`repos/${full}/tags?per_page=50`)) ?? []).filter((t) => stable(t.name));
    tags = raw.map((t) => ({ tag: t.name, sha: t.commit?.sha }));
  }
  tags.sort((a, b) => cmpDesc(a.tag, b.tag));
  tags = tags.slice(0, MAX_VERSIONS);
  if (tags[0] && !tags[0].publishedAt && tags[0].sha) {
    const c = await gh(`repos/${full}/commits/${tags[0].sha}`);
    tags[0].publishedAt = c?.commit?.committer?.date;
  }
  return tags.map((t) => ({
    tag: t.tag,
    version: t.tag.replace(/^v/, ""),
    publishedAt: t.publishedAt ? isoDate(t.publishedAt) : undefined,
    download: `https://github.com/${full}/archive/refs/tags/${encodeURIComponent(t.tag)}.zip`,
  }));
}

async function readLibrary(lib, mirroredIcons = {}) {
  const fetchedAt = new Date().toISOString();
  const sources = [];
  let reg;
  if (lib.source?.kind === "npm") reg = await readNpm(lib.source.name);
  else if (lib.source?.kind === "pub") reg = await readPub(lib.source.name);
  else if (lib.source?.kind === "dub") reg = await readDub(lib.source.name);
  if (reg) sources.push(reg.source);
  const ghFull = lib.github ?? reg?.github;
  const repo = ghFull ? await readGithubRepo(ghFull) : undefined;
  if (repo) sources.push("GitHub");
  const readmes = repo ? await readGithubReadmes(repo.full, repo.defaultBranch) : [];

  let versions = reg?.versions ?? [];
  let latestVersion = reg?.latestVersion ?? "";
  let latestPublishedAt = reg?.latestPublishedAt ?? "";
  let download = reg?.download ?? null;
  let install = reg?.install ?? [];
  if (!reg && repo) {
    const tags = await readGithubReleases(repo.full);
    versions = tags.map(({ version, publishedAt, download }) => ({ version, publishedAt, download }));
    if (tags[0]) {
      latestVersion = tags[0].version;
      latestPublishedAt = tags[0].publishedAt ?? "";
      download = { url: tags[0].download, kind: "source-archive", label: `Download ${tags[0].tag} (.zip)` };
      install = [
        { manager: "git", command: `git clone --branch ${tags[0].tag} --depth 1 ${repo.url}.git` },
        { manager: "git submodule", command: `git submodule add ${repo.url}.git third_party/${repo.full.split("/")[1]}` },
      ];
    } else {
      download = { url: `${repo.url}/archive/HEAD.zip`, kind: "source-archive", label: "Download the default branch (.zip)" };
      install = [{ manager: "git", command: `git clone --depth 1 ${repo.url}.git` }];
    }
  }
  const summary = reg?.summary || repo?.description || "";
  const captured = loadCapturedScreenshots(lib.id);
  const icon = mirroredIcons[lib.id]?.url || lib.icon || "";
  const mergedShots = mergeScreenshots(lib.screenshots, captured);
  const kind = lib.kind || "component";
  const ratingInfo = computeIntrinsicRating(lib, kind);
  const publisherId = inferPublisherId(lib, repo?.url ?? "");
  const license = (reg?.source === "DUB" && repo?.license) || reg?.license || repo?.license || "";
  return {
    id: lib.id,
    name: lib.name,
    ecosystem: lib.ecosystem,
    kind,
    publisherId,
    ratingOverall: ratingInfo.overall,
    rating: ratingInfo.json,
    cardThumb: buildCardThumb(lib.id, captured, mergedShots, lib.name),
    featured: lib.featured,
    collections: lib.collections,
    tags: withOssTag(lib.tags, license),
    summary,
    description: repo?.description && repo.description !== summary ? repo.description : "",
    license,
    repo: repo?.url ?? "",
    homepage: reg?.homepage || repo?.homepage || "",
    icon,
    registries: reg ? [reg.registry] : [],
    latestVersion,
    latestPublishedAt,
    download,
    versions,
    install,
    screenshots: mergedShots,
    demos: lib.demos ?? [],
    examples: lib.examples ?? [],
    related: lib.related ?? [],
    demoRun: lib.demoRun ?? null,
    readmes,
    facts: { sources, fetchedAt, archived: repo?.archived ?? false, defaultBranch: repo?.defaultBranch ?? "main" },
  };
}

// ---------- SQL ----------
const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
function contentHash(lib) {
  const { facts, ...rest } = lib;
  return createHash("sha256").update(JSON.stringify(rest)).digest("hex").slice(0, 32);
}

function buildSql(catalog) {
  const revision = String(Math.floor(Date.parse(catalog.generatedAt) / 1000));
  const now = catalog.generatedAt;
  const lines = ["-- Generated by scripts/seed.mjs. Do not edit; edit seed/libraries.kdl and run the script."];
  for (const e of catalog.ecosystems)
    lines.push(`INSERT OR REPLACE INTO ecosystems (id, name, summary, sort) VALUES (${q(e.id)}, ${q(e.name)}, ${q(e.summary)}, ${q(e.sort)});`);
  lines.push(`DELETE FROM ecosystems WHERE id NOT IN (${catalog.ecosystems.map((e) => q(e.id)).join(", ")});`);
  for (const c of catalog.collections)
    lines.push(`INSERT OR REPLACE INTO collections (id, ecosystem, name, summary, sort) VALUES (${q(c.id)}, ${q(c.ecosystem)}, ${q(c.name)}, ${q(c.summary)}, ${q(c.sort)});`);
  lines.push(`DELETE FROM collections WHERE id NOT IN (${catalog.collections.map((c) => q(c.id)).join(", ")});`);
  for (const p of catalog.publishers ?? []) {
    lines.push(
      `INSERT OR REPLACE INTO publishers (id, name, url, icon_source_kind, icon_source_url, icon_resolved_url, identity_pin_json, updated_at) VALUES (${[
        p.id, p.name, p.url ?? "", p.iconSourceKind ?? "", p.iconSourceUrl ?? "", p.iconResolvedUrl ?? "", JSON.stringify(p.identityPin ?? null), now,
      ].map(q).join(", ")});`,
    );
  }
  if ((catalog.publishers ?? []).length > 0) {
    lines.push(`DELETE FROM publishers WHERE id NOT IN (${catalog.publishers.map((p) => q(p.id)).join(", ")});`);
  }
  const cols = [
    "id", "name", "summary", "description", "ecosystem", "kind", "featured", "license", "repo", "homepage", "icon",
    "card_thumb_json", "rating_overall", "rating_json", "publisher_id",
    "latest_version", "latest_published_at", "download_json", "registries_json", "collections_json", "tags_json",
    "install_json", "versions_json", "screenshots_json", "demos_json", "examples_json", "related_json", "demo_run_json",
    "readmes_json", "facts_json", "search_text", "content_hash", "source", "revision", "updated_at",
  ];
  const updates = cols
    .filter((c) => !["id", "revision", "updated_at"].includes(c))
    .map((c) => `${c} = excluded.${c}`)
    .join(", ");
  for (const l of catalog.libraries) {
    const readmeMeta = (l.readmes ?? []).map(({ content, ...meta }) => meta);
    const search = [l.id, l.name, l.summary, l.description, l.ecosystem, l.publisherId ?? "", ...l.tags, ...l.collections, ...l.registries.map((r) => r.name)]
      .join(" ")
      .toLowerCase();
    const values = [
      l.id, l.name, l.summary, l.description, l.ecosystem, l.kind ?? "component", l.featured ? 1 : 0, l.license, l.repo, l.homepage, l.icon ?? "",
      JSON.stringify(l.cardThumb ?? null), Number(l.ratingOverall ?? 0), JSON.stringify(l.rating ?? null), l.publisherId ?? "",
      l.latestVersion, l.latestPublishedAt, JSON.stringify(l.download), JSON.stringify(l.registries), JSON.stringify(l.collections),
      JSON.stringify(l.tags), JSON.stringify(l.install), JSON.stringify(l.versions),
      JSON.stringify(l.screenshots ?? []), JSON.stringify(l.demos ?? []), JSON.stringify(l.examples ?? []),
      JSON.stringify(l.related ?? []), JSON.stringify(l.demoRun ?? null),
      JSON.stringify(readmeMeta), JSON.stringify(l.facts), search, contentHash(l),
      "seed", revision, now,
    ];
    lines.push(
      `INSERT INTO libraries (${cols.join(", ")}) VALUES (${values.map(q).join(", ")}) ON CONFLICT(id) DO UPDATE SET ` +
        `revision = CASE WHEN libraries.content_hash = excluded.content_hash THEN libraries.revision ELSE excluded.revision END, ` +
        `updated_at = CASE WHEN libraries.content_hash = excluded.content_hash THEN libraries.updated_at ELSE excluded.updated_at END, ` +
        `${updates};`,
    );
    if (l.cardThumb?.staticPath) {
      lines.push(
        `INSERT OR REPLACE INTO preview_cache (library_id, source_url, source_hash, content_type, width, height, bytes, static_path, updated_at) VALUES (${[
          l.id,
          l.cardThumb.sourceUrl || l.cardThumb.staticPath,
          l.cardThumb.sourceHash || "",
          "image/webp",
          Number(l.cardThumb.width) || 640,
          Number(l.cardThumb.height) || 400,
          null,
          l.cardThumb.staticPath,
          now,
        ].map(q).join(", ")});`,
      );
    }
    lines.push(`DELETE FROM library_readmes WHERE library_id = ${q(l.id)};`);
    for (const r of l.readmes ?? []) {
      lines.push(
        `INSERT OR REPLACE INTO library_readmes (library_id, locale, declared_locale, is_default, path, format, display_name, rtl, content, source_url, updated_at) VALUES (${[
          l.id, r.locale, r.declaredLocale ?? "", r.isDefault ? 1 : 0, r.path, r.format, r.displayName, r.rtl ? 1 : 0, r.content ?? "", r.sourceUrl ?? "", now,
        ].map(q).join(", ")});`,
      );
    }
  }
  // Sync SSRF-allowlist table for /media/img/:hash
  lines.push("DELETE FROM readme_images;");
  for (const img of catalog.readmeImages ?? []) {
    lines.push(`INSERT OR REPLACE INTO readme_images (hash, url, updated_at) VALUES (${q(img.hash)}, ${q(img.url)}, ${q(now)});`);
  }
  const ids = catalog.libraries.map((l) => q(l.id)).join(", ");
  lines.push(`DELETE FROM library_readmes WHERE library_id NOT IN (${ids});`);
  lines.push(`INSERT OR REPLACE INTO removed (id, revision) SELECT id, ${q(revision)} FROM libraries WHERE source = 'seed' AND id NOT IN (${ids});`);
  lines.push(`DELETE FROM libraries WHERE source = 'seed' AND id NOT IN (${ids});`);
  lines.push(`DELETE FROM removed WHERE id IN (${ids});`);
  lines.push(
    `INSERT OR REPLACE INTO meta (key, value) SELECT 'revision', CAST(COALESCE(MAX(r), 0) AS TEXT) FROM (SELECT CAST(revision AS INTEGER) AS r FROM libraries UNION ALL SELECT CAST(revision AS INTEGER) FROM removed);`,
  );
  return lines.join("\n") + "\n";
}

// ---------- main ----------
const catalogPath = join(seedDir, "catalog.json");
let catalog;
const cur = readCuration();
const mirroredIcons = loadMirroredIcons();
if (offline) {
  if (!existsSync(catalogPath)) throw new Error("seed/catalog.json is missing; run without --offline first");
  const prev = JSON.parse(readFileSync(catalogPath, "utf8"));
  const curById = new Map(cur.libraries.map((l) => [l.id, l]));
  const libraries = prev.libraries.map((old) => {
    const c = curById.get(old.id);
    if (!c) return old;
    const captured = loadCapturedScreenshots(old.id);
    const mergedShots = mergeScreenshots(c.screenshots, captured);
    const kind = c.kind || old.kind || "component";
    const ratingInfo = computeIntrinsicRating(c, kind);
    const publisherId = inferPublisherId(c, old.repo);
    return {
      ...old,
      name: c.name,
      kind,
      publisherId,
      ratingOverall: ratingInfo.overall,
      rating: ratingInfo.json,
      cardThumb: buildCardThumb(old.id, captured, mergedShots, c.name),
      featured: c.featured,
      collections: c.collections,
      tags: withOssTag(c.tags, old.license),
      icon: mirroredIcons[old.id]?.url || c.icon || "",
      demos: c.demos ?? [],
      examples: c.examples ?? [],
      related: c.related ?? [],
      demoRun: c.demoRun ?? null,
      screenshots: mergedShots,
    };
  });
  applyHostEnvelopes(libraries, curById);
  const publishers = mergePublishers(cur.publishers, libraries);
  const readmeImages = collectCatalogReadmeImages(libraries);
  catalog = {
    generatedAt: new Date().toISOString(),
    site: SITE_URL,
    ecosystems: cur.ecosystems,
    collections: cur.collections,
    publishers,
    readmeImages,
    libraries,
  };
  writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n", "utf8");
  console.log(`Offline merged ${libraries.length} libraries, ${publishers.length} publishers, ${readmeImages.length} README images -> seed/catalog.json`);
} else {
  const previous = existsSync(catalogPath) ? JSON.parse(readFileSync(catalogPath, "utf8")) : { libraries: [] };
  const libraries = [];
  const failed = [];
  for (const lib of cur.libraries) {
    try {
      const l = await readLibrary(lib, mirroredIcons);
      libraries.push(l);
      console.log(`ok    ${lib.id.padEnd(26)} ${l.latestVersion.padEnd(10)} ${(l.license || "-").padEnd(18)} ${l.facts.sources.join("+")}`);
    } catch (err) {
      const old = previous.libraries.find((p) => p.id === lib.id);
      if (!old) throw new Error(`${lib.id}: ${err.message} (and no earlier facts to keep)`);
      failed.push(lib.id);
      const captured = loadCapturedScreenshots(lib.id);
      const mergedShots = mergeScreenshots(lib.screenshots, captured);
      const kind = lib.kind || old.kind || "component";
      const ratingInfo = computeIntrinsicRating(lib, kind);
      const publisherId = inferPublisherId(lib, old.repo);
      libraries.push({
        ...old,
        kind,
        publisherId,
        ratingOverall: ratingInfo.overall,
        rating: ratingInfo.json,
        cardThumb: buildCardThumb(lib.id, captured, mergedShots, lib.name),
        icon: mirroredIcons[lib.id]?.url || lib.icon || old.icon || "",
        demos: lib.demos ?? old.demos ?? [],
        examples: lib.examples ?? old.examples ?? [],
        related: lib.related ?? old.related ?? [],
        demoRun: lib.demoRun ?? old.demoRun ?? null,
        tags: withOssTag(lib.tags ?? old.tags, old.license),
        screenshots: mergedShots,
      });
      console.warn(`kept  ${lib.id}: ${err.message}; reusing facts from ${old.facts.fetchedAt}`);
    }
  }
  applyHostEnvelopes(libraries, new Map(cur.libraries.map((l) => [l.id, l])));
  const publishers = mergePublishers(cur.publishers, libraries);
  const readmeImages = collectCatalogReadmeImages(libraries);
  catalog = { generatedAt: new Date().toISOString(), site: SITE_URL, ecosystems: cur.ecosystems, collections: cur.collections, publishers, readmeImages, libraries };
  writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n", "utf8");
  console.log(`\n${libraries.length} libraries, ${publishers.length} publishers, ${readmeImages.length} README images (${failed.length} kept from the last run) -> seed/catalog.json`);
}

mkdirSync(outDir, { recursive: true });
const sqlPath = join(outDir, "seed.sql");
writeFileSync(sqlPath, buildSql(catalog), "utf8");
console.log(`SQL -> ${sqlPath}`);

if (applyTarget) {
  execFileSync("npx", ["wrangler", "d1", "execute", DB_NAME, `--${applyTarget}`, "--file", sqlPath, "--yes"], {
    cwd: appDir,
    stdio: "inherit",
    shell: process.platform === "win32",
    windowsHide: true,
  });
}

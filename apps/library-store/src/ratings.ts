/**
 * Package-type-aware 5-axis architectural analytics, multiplicative capability
 * modifiers, spider fitness area math, host-engine envelope factoring, and
 * ZERO-inline-style pure SVG renderers.
 *
 * Colors come strictly from CSS classes; geometry uses SVG attributes and
 * `<clipPath>` so the strict CSP (`style-src 'self'`) is never violated.
 */
import { esc } from "./html";
import type {
  CapabilityFact,
  CapabilityStatus,
  HostEnvelope,
  LibraryRating,
  MetricColorKey,
  RatingAxis,
  RatingModifier,
  RatingTier,
  ReviewConfidence,
} from "./model";

export const VISUAL_KINDS = new Set(["component", "gui-engine", "visual", "theme"]);

export function isVisualKind(kind: string | undefined): boolean {
  return VISUAL_KINDS.has((kind ?? "").toLowerCase());
}

export interface AxisSpec {
  key: "architecture" | "capabilities" | "integration" | "coverage" | "maintenance";
  label: string;
  shortLabel: string;
  weight: number;
  colorKey: MetricColorKey;
}

export const AXIS_SPECS: Record<string, AxisSpec[]> = {
  "gui-engine": [
    { key: "architecture", label: "Architecture", shortLabel: "Arch", weight: 0.25, colorKey: "arch" },
    { key: "capabilities", label: "Graphics & Rendering", shortLabel: "Graphics", weight: 0.25, colorKey: "cap" },
    { key: "integration", label: "OS & Embedding", shortLabel: "OS/Embed", weight: 0.20, colorKey: "int" },
    { key: "coverage", label: "Widgets & Toolkit", shortLabel: "Widgets", weight: 0.15, colorKey: "cov" },
    { key: "maintenance", label: "Maintenance", shortLabel: "Maint", weight: 0.15, colorKey: "mnt" },
  ],
  component: [
    { key: "architecture", label: "Architecture", shortLabel: "Arch", weight: 0.25, colorKey: "arch" },
    { key: "capabilities", label: "Accessibility & UX", shortLabel: "A11y/UX", weight: 0.25, colorKey: "cap" },
    { key: "integration", label: "Theming & Escape", shortLabel: "Theming", weight: 0.15, colorKey: "int" },
    { key: "coverage", label: "Components", shortLabel: "Comps", weight: 0.20, colorKey: "cov" },
    { key: "maintenance", label: "Maintenance", shortLabel: "Maint", weight: 0.15, colorKey: "mnt" },
  ],
  theme: [
    { key: "architecture", label: "Token System", shortLabel: "Tokens", weight: 0.25, colorKey: "arch" },
    { key: "capabilities", label: "Visual Craft", shortLabel: "Craft", weight: 0.25, colorKey: "cap" },
    { key: "integration", label: "Host Coverage", shortLabel: "Coverage", weight: 0.20, colorKey: "int" },
    { key: "coverage", label: "Modes & Density", shortLabel: "Modes", weight: 0.15, colorKey: "cov" },
    { key: "maintenance", label: "Sync & Maintenance", shortLabel: "Maint", weight: 0.15, colorKey: "mnt" },
  ],
  default: [
    { key: "architecture", label: "Architecture", shortLabel: "Arch", weight: 0.25, colorKey: "arch" },
    { key: "capabilities", label: "Capabilities", shortLabel: "Cap", weight: 0.20, colorKey: "cap" },
    { key: "integration", label: "Integration", shortLabel: "Integ", weight: 0.15, colorKey: "int" },
    { key: "coverage", label: "Completeness", shortLabel: "Complete", weight: 0.25, colorKey: "cov" },
    { key: "maintenance", label: "Maintenance", shortLabel: "Maint", weight: 0.15, colorKey: "mnt" },
  ],
};

export function axisSpecsFor(kind: string): AxisSpec[] {
  return AXIS_SPECS[kind] ?? AXIS_SPECS.default;
}

export const AXIS_LABELS: Record<string, { completeness: string; modernity: string; maintenance: string }> = {
  component: {
    completeness: "Components & A11y",
    modernity: "Modern Architecture",
    maintenance: "Maintenance",
  },
  "gui-engine": {
    completeness: "Toolkit & Widgets",
    modernity: "Rendering & API",
    maintenance: "Maintenance",
  },
  theme: {
    completeness: "Modes & Coverage",
    modernity: "Token System",
    maintenance: "Sync & Maintenance",
  },
  default: {
    completeness: "Completeness",
    modernity: "Modernity",
    maintenance: "Maintenance",
  },
};

export function axisLabelsFor(kind: string): { completeness: string; modernity: string; maintenance: string } {
  return AXIS_LABELS[kind] ?? AXIS_LABELS.default;
}

const SHORT_LABEL_BY_KEY = new Map<string, string>([
  ["architecture", "Arch"],
  ["capabilities", "Cap"],
  ["integration", "Integ"],
  ["coverage", "Cov"],
  ["maintenance", "Maint"],
  ["completeness", "Complete"],
  ["modernity", "Modern"],
]);

function shortLabelFor(kind: string, axis: RatingAxis): string {
  const spec = axisSpecsFor(kind).find((s) => s.key === axis.key);
  if (spec) return spec.shortLabel;
  return SHORT_LABEL_BY_KEY.get(axis.key) ?? (axis.label.length > 10 ? axis.label.slice(0, 9) + "…" : axis.label);
}

const VALID_TIERS = new Set<RatingTier>(["solid", "rising", "niche", "legacy", "caution"]);
const VALID_COLOR_KEYS = new Set<MetricColorKey>(["arch", "cap", "int", "cov", "mnt"]);
const VALID_CAP_STATUS = new Set<CapabilityStatus>(["good", "mid", "warn", "bad"]);
const VALID_CONFIDENCE = new Set<ReviewConfidence>(["hands-on", "code-audit", "registry-review"]);

const TIER_RANK: Record<RatingTier, number> = {
  solid: 5,
  rising: 4,
  niche: 3,
  legacy: 2,
  caution: 1,
};

export function tierLabel(tier: RatingTier | null | undefined): string {
  if (tier === "solid") return "Solid Pick";
  if (tier === "rising") return "New & Rising";
  if (tier === "niche") return "Niche";
  if (tier === "legacy") return "Legacy";
  if (tier === "caution") return "Stalled";
  return "";
}

export function confidenceLabel(c: ReviewConfidence | undefined): string {
  if (c === "hands-on") return "Hands-on";
  if (c === "code-audit") return "Code audit";
  if (c === "registry-review") return "Registry review";
  return "";
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clamp5(n: number): number {
  return Math.min(5, Math.max(0, Number.isFinite(n) ? n : 0));
}

interface TraitRule {
  display: string;
  status: CapabilityStatus;
  penalties?: { axis: string; factor: number; reason: string }[];
}

interface TraitDef {
  label: string;
  values: Record<string, TraitRule>;
}

const CAPABILITY_RULES: Record<string, Record<string, TraitDef>> = {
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

export function evaluateCapabilities(
  kind: string,
  caps: Record<string, unknown> | undefined | null,
): { capabilities: CapabilityFact[]; modifiers: RatingModifier[]; multipliers: Record<string, number>; superseded: boolean } {
  const rules = CAPABILITY_RULES[kind] ?? {};
  const capabilities: CapabilityFact[] = [];
  const modifiers: RatingModifier[] = [];
  const multipliers: Record<string, number> = {};
  let superseded = false;

  if (!caps || typeof caps !== "object") {
    return { capabilities, modifiers, multipliers, superseded };
  }

  for (const [key, rawVal] of Object.entries(caps)) {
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
    capabilities.push({
      key,
      label: trait.label,
      value,
      display: rule.display,
      status: rule.status,
    });
    for (const p of rule.penalties ?? []) {
      modifiers.push({
        trait: trait.label,
        value: rule.display,
        axis: p.axis,
        factor: p.factor,
        reason: p.reason,
      });
      multipliers[p.axis] = (multipliers[p.axis] ?? 1) * p.factor;
    }
  }

  for (const axis of Object.keys(multipliers)) {
    multipliers[axis] = Math.round(Math.min(1, Math.max(0.3, multipliers[axis])) * 100) / 100;
  }

  return { capabilities, modifiers, multipliers, superseded };
}

/**
 * Weighted spider polygon area ratio in [0, 100].
 * Sum over adjacent pairs: ((w_i + w_{i+1}) / 2) * r_i * r_{i+1}, where r_i = score_i / 5.
 * When all axes equal `s`, areaPct = round((s / 5)^2 * 100) and intrinsic = 5 * sqrt(areaRatio) = s.
 */
export function computePolygonAreaPct(axes: Pick<RatingAxis, "score" | "raw" | "weight">[], useRaw = false): number {
  const n = axes.length;
  if (n === 0) return 0;
  const totalW = axes.reduce((acc, a) => acc + (a.weight > 0 ? a.weight : 1), 0);
  if (totalW <= 0) return 0;
  let areaRatio = 0;
  for (let i = 0; i < n; i++) {
    const a = axes[i];
    const b = axes[(i + 1) % n];
    const wa = (a.weight > 0 ? a.weight : 1) / totalW;
    const wb = (b.weight > 0 ? b.weight : 1) / totalW;
    const ra = clamp5(useRaw ? a.raw : a.score) / 5;
    const rb = clamp5(useRaw ? b.raw : b.score) / 5;
    areaRatio += ((wa + wb) / 2) * ra * rb;
  }
  return Math.round(Math.min(1, Math.max(0, areaRatio)) * 100);
}

function computeAreaRatio(axes: Pick<RatingAxis, "score" | "weight">[]): number {
  const n = axes.length;
  if (n === 0) return 0;
  const totalW = axes.reduce((acc, a) => acc + (a.weight > 0 ? a.weight : 1), 0);
  if (totalW <= 0) return 0;
  let areaRatio = 0;
  for (let i = 0; i < n; i++) {
    const a = axes[i];
    const b = axes[(i + 1) % n];
    const wa = (a.weight > 0 ? a.weight : 1) / totalW;
    const wb = (b.weight > 0 ? b.weight : 1) / totalW;
    const ra = clamp5(a.score) / 5;
    const rb = clamp5(b.score) / 5;
    areaRatio += ((wa + wb) / 2) * ra * rb;
  }
  return Math.min(1, Math.max(0, areaRatio));
}

export interface HostInput {
  id: string;
  name: string;
  overall: number;
  architecture?: number;
  areaPct?: number;
  tier?: RatingTier | null;
  inCatalog?: boolean;
}

export function computeHostEnvelope(
  intrinsic: number,
  host: HostInput,
): { overall: number; host: HostEnvelope } {
  const hostOverall = clamp5(host.overall);
  const factor = Math.pow(Math.min(5, Math.max(0.5, hostOverall)) / 5, 0.75);
  const overall = round1(Math.min(intrinsic, intrinsic * factor));
  return {
    overall,
    host: {
      id: host.id,
      name: host.name,
      overall: round1(hostOverall),
      ...(host.architecture !== undefined ? { architecture: round1(clamp5(host.architecture)) } : {}),
      ...(host.areaPct !== undefined ? { areaPct: Math.round(host.areaPct) } : {}),
      tier: host.tier ?? null,
      factor: Math.round(factor * 1000) / 1000,
      inCatalog: Boolean(host.inCatalog),
    },
  };
}

export function deriveTier(params: {
  kind: string;
  overall: number;
  axes: RatingAxis[];
  superseded: boolean;
  host: HostEnvelope | null;
  manualTier?: RatingTier | null;
}): RatingTier | null {
  const { kind, overall, axes, superseded, host, manualTier } = params;
  const byKey = new Map(axes.map((a) => [a.key, a.score]));
  const arch = byKey.get("architecture") ?? overall;
  const cap = byKey.get("capabilities") ?? overall;
  const cov = byKey.get("coverage") ?? byKey.get("completeness") ?? overall;
  const mnt = byKey.get("maintenance") ?? overall;
  const minAxis = axes.length ? Math.min(...axes.map((a) => a.score)) : overall;

  let derived: RatingTier | null;
  if (superseded) {
    derived = "legacy";
  } else if (mnt < 2.8) {
    derived = "caution";
  } else if (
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
  } else {
    derived = null;
  }

  // Manual tier overrides may only downgrade, never promote past an evidence gate.
  if (manualTier && derived && TIER_RANK[manualTier] < TIER_RANK[derived]) {
    return manualTier;
  }
  return derived;
}

export interface ComputeRatingInput {
  kind: string;
  rawScores: {
    architecture?: number;
    capabilities?: number;
    integration?: number;
    coverage?: number;
    maintenance?: number;
    completeness?: number;
    modernity?: number;
  };
  capabilities?: Record<string, unknown>;
  host?: HostInput | null;
  tier?: RatingTier | null;
  superseded?: boolean;
  takeaway?: string;
  caveats?: string[];
  confidence?: ReviewConfidence;
  reviewed?: string;
}

export function computeRating(input: ComputeRatingInput): LibraryRating {
  const kind = input.kind || "component";
  const specs = axisSpecsFor(kind);
  const capsInput: Record<string, unknown> = { ...(input.capabilities ?? {}) };
  if (input.superseded && capsInput.superseded === undefined) {
    capsInput.superseded = true;
  }
  const { capabilities, modifiers, multipliers, superseded } = evaluateCapabilities(kind, capsInput);

  const rawByKey: Record<string, number> = {
    architecture: Number(input.rawScores.architecture ?? input.rawScores.modernity ?? 0),
    capabilities: Number(input.rawScores.capabilities ?? input.rawScores.completeness ?? input.rawScores.modernity ?? 0),
    integration: Number(input.rawScores.integration ?? input.rawScores.modernity ?? input.rawScores.completeness ?? 0),
    coverage: Number(input.rawScores.coverage ?? input.rawScores.completeness ?? 0),
    maintenance: Number(input.rawScores.maintenance ?? 0),
  };

  const axes: RatingAxis[] = specs.map((spec) => {
    const raw = round1(clamp5(rawByKey[spec.key] ?? 0));
    const multiplier = Math.round(Math.min(1, Math.max(0.3, multipliers[spec.key] ?? 1)) * 100) / 100;
    const score = round1(clamp5(raw * multiplier));
    return {
      key: spec.key,
      label: spec.label,
      score,
      raw,
      multiplier,
      weight: spec.weight,
      colorKey: spec.colorKey,
    };
  });

  const areaRatio = computeAreaRatio(axes);
  const areaPct = Math.round(areaRatio * 100);
  const rawAreaPct = computePolygonAreaPct(axes, true);
  const intrinsic = round1(5 * Math.sqrt(areaRatio));

  let overall = intrinsic;
  let host: HostEnvelope | null = null;
  if (input.host) {
    const env = computeHostEnvelope(intrinsic, input.host);
    overall = env.overall;
    host = env.host;
  }

  const byKey = new Map(axes.map((a) => [a.key, a.score]));
  const tier = deriveTier({
    kind,
    overall,
    axes,
    superseded,
    host,
    manualTier: input.tier ?? null,
  });

  return {
    overall,
    intrinsic,
    areaPct,
    rawAreaPct,
    tier,
    kind,
    axes,
    scores: {
      completeness: byKey.get("coverage") ?? intrinsic,
      modernity: byKey.get("architecture") ?? intrinsic,
      maintenance: byKey.get("maintenance") ?? intrinsic,
      architecture: byKey.get("architecture") ?? intrinsic,
      capabilities: byKey.get("capabilities") ?? intrinsic,
      integration: byKey.get("integration") ?? intrinsic,
      coverage: byKey.get("coverage") ?? intrinsic,
    },
    capabilities,
    modifiers,
    host,
    takeaway: input.takeaway ?? "",
    caveats: input.caveats ?? [],
    confidence: input.confidence && VALID_CONFIDENCE.has(input.confidence) ? input.confidence : "",
    reviewed: input.reviewed ?? "",
  };
}

export function normalizeRating(raw: unknown): LibraryRating | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const overallRaw = Number(r.overall);
  if (!Number.isFinite(overallRaw) || overallRaw <= 0) return null;
  const overall = round1(clamp5(overallRaw));
  const tier = typeof r.tier === "string" && VALID_TIERS.has(r.tier as RatingTier) ? (r.tier as RatingTier) : null;
  const kind = typeof r.kind === "string" ? r.kind : "component";
  const labels = axisLabelsFor(kind);
  const specs = axisSpecsFor(kind);
  const fallbackColorKeys: MetricColorKey[] = ["cov", "arch", "mnt", "cap", "int"];
  const rawAxes = Array.isArray(r.axes) ? (r.axes as Record<string, unknown>[]) : [];
  const rawScores = (r.scores && typeof r.scores === "object" ? r.scores : {}) as Record<string, unknown>;

  let axes: RatingAxis[];
  if (rawAxes.length > 0) {
    const defaultW = Math.round((1 / rawAxes.length) * 1000) / 1000;
    axes = rawAxes
      .map((a, idx) => {
        const key = String(a.key ?? "");
        const score = round1(clamp5(Number(a.score) || 0));
        const rawScore = Number.isFinite(Number(a.raw)) ? round1(clamp5(Number(a.raw))) : score;
        const multiplier = Number.isFinite(Number(a.multiplier)) ? Math.min(1, Math.max(0.3, Number(a.multiplier))) : 1;
        const weight = Number.isFinite(Number(a.weight)) && Number(a.weight) > 0 ? Number(a.weight) : defaultW;
        const specColor = specs.find((s) => s.key === key)?.colorKey;
        const colorKey =
          typeof a.colorKey === "string" && VALID_COLOR_KEYS.has(a.colorKey as MetricColorKey)
            ? (a.colorKey as MetricColorKey)
            : specColor ?? fallbackColorKeys[idx % fallbackColorKeys.length];
        return {
          key,
          label: String(a.label ?? a.key ?? ""),
          score,
          raw: rawScore,
          multiplier,
          weight,
          colorKey,
        };
      })
      .filter((a) => a.key);
  } else {
    axes = (["completeness", "modernity", "maintenance"] as const)
      .filter((k) => Number.isFinite(Number(rawScores[k])))
      .map((k, idx) => {
        const score = round1(clamp5(Number(rawScores[k]) || 0));
        return {
          key: k,
          label: labels[k],
          score,
          raw: score,
          multiplier: 1,
          weight: Math.round((1 / 3) * 1000) / 1000,
          colorKey: k === "modernity" ? "arch" : k === "maintenance" ? "mnt" : fallbackColorKeys[idx],
        };
      });
  }

  const computedArea = axes.length ? computePolygonAreaPct(axes, false) : Math.round(Math.pow(overall / 5, 2) * 100);
  const computedRawArea = axes.length ? computePolygonAreaPct(axes, true) : computedArea;
  const areaPct = Number.isFinite(Number(r.areaPct)) ? Math.min(100, Math.max(0, Math.round(Number(r.areaPct)))) : computedArea;
  const rawAreaPct = Number.isFinite(Number(r.rawAreaPct)) ? Math.min(100, Math.max(0, Math.round(Number(r.rawAreaPct)))) : computedRawArea;
  const intrinsic = Number.isFinite(Number(r.intrinsic)) && Number(r.intrinsic) > 0 ? round1(clamp5(Number(r.intrinsic))) : overall;

  const capabilities: CapabilityFact[] = Array.isArray(r.capabilities)
    ? (r.capabilities as Record<string, unknown>[])
        .map((c) => ({
          key: String(c.key ?? ""),
          label: String(c.label ?? c.key ?? ""),
          value: String(c.value ?? ""),
          display: String(c.display ?? c.value ?? ""),
          status:
            typeof c.status === "string" && VALID_CAP_STATUS.has(c.status as CapabilityStatus)
              ? (c.status as CapabilityStatus)
              : ("mid" as CapabilityStatus),
        }))
        .filter((c) => c.key)
    : [];

  const modifiers: RatingModifier[] = Array.isArray(r.modifiers)
    ? (r.modifiers as Record<string, unknown>[])
        .map((m) => ({
          trait: String(m.trait ?? ""),
          value: String(m.value ?? ""),
          axis: String(m.axis ?? ""),
          factor: Number(m.factor) || 1,
          reason: String(m.reason ?? ""),
        }))
        .filter((m) => m.axis && m.factor < 1)
    : [];

  let host: HostEnvelope | null = null;
  if (r.host && typeof r.host === "object") {
    const h = r.host as Record<string, unknown>;
    const hOverall = Number(h.overall);
    if (h.id && Number.isFinite(hOverall) && hOverall > 0) {
      host = {
        id: String(h.id),
        name: String(h.name ?? h.id),
        overall: round1(clamp5(hOverall)),
        ...(Number.isFinite(Number(h.architecture)) ? { architecture: round1(clamp5(Number(h.architecture))) } : {}),
        ...(Number.isFinite(Number(h.areaPct)) ? { areaPct: Math.round(Number(h.areaPct)) } : {}),
        tier: typeof h.tier === "string" && VALID_TIERS.has(h.tier as RatingTier) ? (h.tier as RatingTier) : null,
        factor: Number.isFinite(Number(h.factor)) ? Number(h.factor) : Math.round(Math.pow(Math.max(0.5, hOverall) / 5, 0.75) * 1000) / 1000,
        inCatalog: Boolean(h.inCatalog),
      };
    }
  }

  const confidence: ReviewConfidence =
    typeof r.confidence === "string" && VALID_CONFIDENCE.has(r.confidence as ReviewConfidence) ? (r.confidence as ReviewConfidence) : "";

  const caveats = Array.isArray(r.caveats) ? r.caveats.map((c) => String(c)).filter(Boolean) : [];

  const archScore = Number(rawScores.architecture ?? axes.find((a) => a.key === "architecture")?.score);
  const capScore = Number(rawScores.capabilities ?? axes.find((a) => a.key === "capabilities")?.score);
  const intScore = Number(rawScores.integration ?? axes.find((a) => a.key === "integration")?.score);
  const covScore = Number(rawScores.coverage ?? axes.find((a) => a.key === "coverage")?.score);

  return {
    overall,
    intrinsic,
    areaPct,
    rawAreaPct,
    tier,
    kind,
    axes,
    scores: {
      completeness: Number(rawScores.completeness ?? axes.find((a) => a.key === "completeness" || a.key === "coverage")?.score ?? overall),
      modernity: Number(rawScores.modernity ?? axes.find((a) => a.key === "modernity" || a.key === "architecture")?.score ?? overall),
      maintenance: Number(rawScores.maintenance ?? axes.find((a) => a.key === "maintenance")?.score ?? overall),
      ...(Number.isFinite(archScore) ? { architecture: archScore } : {}),
      ...(Number.isFinite(capScore) ? { capabilities: capScore } : {}),
      ...(Number.isFinite(intScore) ? { integration: intScore } : {}),
      ...(Number.isFinite(covScore) ? { coverage: covScore } : {}),
    },
    capabilities,
    modifiers,
    host,
    takeaway: typeof r.takeaway === "string" ? r.takeaway : "",
    caveats,
    confidence,
    reviewed: typeof r.reviewed === "string" ? r.reviewed : "",
  };
}

export function weakestAxisFlag(
  rating: LibraryRating,
): { label: string; shortLabel: string; score: number; colorKey: MetricColorKey } | null {
  if (!rating.axes.length) return null;
  let worst = rating.axes[0];
  for (const a of rating.axes) {
    if (a.score < worst.score) worst = a;
  }
  if (worst.score >= 3.0) return null;
  return {
    label: worst.label,
    shortLabel: shortLabelFor(rating.kind, worst),
    score: worst.score,
    colorKey: worst.colorKey,
  };
}

export function ratingSummaryTitle(rating: LibraryRating): string {
  const parts = rating.axes.map((a) => {
    const mult = a.multiplier < 0.99 ? ` (×${a.multiplier.toFixed(2)})` : "";
    return `${a.label} ${a.score.toFixed(1)}${mult}`;
  });
  const tier = tierLabel(rating.tier);
  const env = rating.host && Math.abs(rating.intrinsic - rating.overall) >= 0.1
    ? ` · ${rating.intrinsic.toFixed(1)} in ${rating.host.name} (${rating.host.overall.toFixed(1)})`
    : "";
  const body = `${parts.join(" · ")} · Fitness area ${rating.areaPct}%${env}`;
  return tier ? `${tier} — ${body}` : body;
}

const STAR_PATH =
  "M9 1.2l2.35 4.76 5.25.76-3.8 3.7.9 5.23L9 13.18l-4.7 2.47.9-5.23-3.8-3.7 5.25-.76L9 1.2z";

const STAR_OFFSETS = [0, 20, 40, 60, 80];

/**
 * Render 5 subdivided stars as a crisp inline SVG with zero `style` attributes.
 * Fractionally fills across all 5 stars via a `<clipPath>` rectangle.
 */
export function renderStarsSvg(score: number, uid: string, size: "sm" | "md" = "sm"): string {
  const clamped = clamp5(score);
  const fillW = ((clamped / 5) * 100).toFixed(1);
  const safeId = uid.replace(/[^a-zA-Z0-9_-]/g, "_");
  const clipId = `sc-${safeId}`;
  const w = size === "md" ? 105 : 80;
  const h = size === "md" ? 19 : 14;
  const stars = STAR_OFFSETS.map((x) =>
    x === 0 ? `<path d="${STAR_PATH}"/>` : `<path transform="translate(${x} 0)" d="${STAR_PATH}"/>`,
  ).join("");
  return `<svg class="stars-svg stars-${size}" viewBox="0 0 98 18" width="${w}" height="${h}" role="img" aria-label="${esc(clamped.toFixed(1))} out of 5 stars"><defs><clipPath id="${clipId}"><rect x="0" y="0" width="${fillW}" height="18"/></clipPath></defs><g class="stars-track">${stars}</g><g class="stars-fill" clip-path="url(#${clipId})">${stars}</g></svg>`;
}

/**
 * Large segmented rating bar: saturated axis contribution overlaid on a
 * low-saturation full-potential track, plus hatched/muted penalty delta for
 * architectural weight down-scaling and an optional host-envelope ceiling line.
 */
export function renderSegmentedRatingBarSvg(rating: LibraryRating, uid: string, libraryId?: string): string {
  const W = 600;
  const hasEnvMarker = Boolean(rating.host && rating.overall < rating.intrinsic - 0.1);
  const barY = hasEnvMarker ? 30 : 20;
  const barH = 30;
  const H = hasEnvMarker ? 84 : 74;
  const scoreLblY = hasEnvMarker ? 23 : 13;
  const axisLblY = hasEnvMarker ? 75 : 65;
  const gap = 3;
  const axes = rating.axes;
  if (!axes.length) return "";
  const safeId = uid.replace(/[^a-zA-Z0-9_-]/g, "_");
  const clipId = `segc-${safeId}`;
  const totalW = axes.reduce((s, a) => s + (a.weight > 0 ? a.weight : 1), 0) || 1;
  const usableW = W - gap * (axes.length - 1);

  let x = 0;
  const barRects: string[] = [];
  const barLabels: string[] = [];
  const hitTargets: string[] = [];
  const ariaParts: string[] = [];

  for (let i = 0; i < axes.length; i++) {
    const a = axes[i];
    const wNorm = (a.weight > 0 ? a.weight : 1) / totalW;
    const wPct = Math.round(wNorm * 100);
    const segW = i === axes.length - 1 ? Math.max(8, W - x) : Math.max(8, wNorm * usableW);
    const effW = segW * (clamp5(a.score) / 5);
    const rawW = segW * (clamp5(a.raw) / 5);
    const cx = x + segW / 2;
    const shortLbl = shortLabelFor(rating.kind, a);

    // Low-saturation full-potential track
    barRects.push(
      `<rect class="seg-bg seg-bg-${a.colorKey}" x="${x.toFixed(1)}" y="${barY}" width="${segW.toFixed(1)}" height="${barH}"/>`,
    );
    // Ghost band showing exact score lost to architectural penalty modifiers
    if (a.raw > a.score + 0.05 && rawW > effW + 0.5) {
      barRects.push(
        `<rect class="seg-lost seg-lost-${a.colorKey}" x="${(x + effW).toFixed(1)}" y="${barY}" width="${(rawW - effW).toFixed(1)}" height="${barH}"/>`,
      );
    }
    // Saturated foreground fill for effective score
    if (effW > 0.5) {
      barRects.push(
        `<rect class="seg-fill seg-fill-${a.colorKey}" x="${x.toFixed(1)}" y="${barY}" width="${effW.toFixed(1)}" height="${barH}"/>`,
      );
    }
    if (segW >= 54) {
      barLabels.push(
        `<text class="seg-score-lbl" x="${cx.toFixed(1)}" y="${scoreLblY}" text-anchor="middle">${esc(a.score.toFixed(1))}${a.multiplier < 0.99 ? ` ×${a.multiplier.toFixed(2)}` : ""}</text>`,
      );
      barLabels.push(
        `<text class="seg-axis-lbl" x="${cx.toFixed(1)}" y="${axisLblY}" text-anchor="middle">${esc(shortLbl)} (${wPct}%)</text>`,
      );
    }

    const axisReasons = rating.modifiers.filter((m) => m.axis === a.key).map((m) => m.reason);
    const deltaText =
      a.multiplier < 0.99
        ? `${a.raw.toFixed(1)} → ${a.score.toFixed(1)} (×${a.multiplier.toFixed(2)})`
        : "1.00× (no penalty)";
    const titleText =
      `${a.label} (${wPct}% weight): ${a.score.toFixed(1)} / 5` +
      (a.multiplier < 0.99 ? ` (raw ${a.raw.toFixed(1)}, ×${a.multiplier.toFixed(2)})` : " (1.00×)") +
      (axisReasons.length ? ` — ${axisReasons.join("; ")}` : "");
    const tipAttrs =
      `class="seg-hit" data-axis-key="${esc(a.key)}"` +
      ` data-tip-title="${esc(a.label)}"` +
      ` data-tip-weight="${wPct}%"` +
      ` data-tip-score="${esc(a.score.toFixed(1))} / 5"` +
      ` data-tip-delta="${esc(deltaText)}"` +
      ` data-tip-reasons="${esc(axisReasons.join(" · "))}"` +
      ` aria-label="${esc(titleText)}"`;
    const hitInner = `<rect class="seg-hit-rect" x="${x.toFixed(1)}" y="${barY}" width="${segW.toFixed(1)}" height="${barH}" rx="4" ry="4"/><title>${esc(titleText)}</title>`;
    hitTargets.push(
      libraryId
        ? `<a ${tipAttrs} href="/libraries/${esc(libraryId)}/analytics/${esc(a.key)}">${hitInner}</a>`
        : `<g ${tipAttrs} tabindex="0" role="group">${hitInner}</g>`,
    );

    ariaParts.push(`${a.label} ${a.score.toFixed(1)} of 5`);
    x += segW + gap;
  }

  let envMarker = "";
  if (hasEnvMarker && rating.host) {
    const envX = Math.min(W - 2, Math.max(2, (clamp5(rating.host.overall) / 5) * W));
    const anchor = envX > W - 90 ? "end" : envX < 90 ? "start" : "middle";
    envMarker = `<line class="seg-env-line" x1="${envX.toFixed(1)}" y1="${barY - 5}" x2="${envX.toFixed(1)}" y2="${barY + barH + 5}"/>` +
      `<text class="seg-env-lbl" x="${envX.toFixed(1)}" y="11" text-anchor="${anchor}">Host ${esc(rating.host.overall.toFixed(1))}</text>`;
  }

  return `<svg class="seg-bar-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weighted score breakdown: ${esc(ariaParts.join(", "))}"><defs><clipPath id="${clipId}"><rect x="0" y="${barY}" width="${W}" height="${barH}" rx="7" ry="7"/></clipPath></defs><g clip-path="url(#${clipId})">${barRects.join("")}</g>${barLabels.join("")}${envMarker}${hitTargets.join("")}</svg>`;
}

/**
 * Spider / radar chart showing effective fitness polygon, pre-penalty dashed
 * polygon (when architectural modifiers apply), and host engine envelope ring.
 */
export function renderSpiderChartSvg(rating: LibraryRating, _uid: string): string {
  const axes = rating.axes;
  const n = axes.length;
  if (n < 3) return "";
  const W = 340;
  const H = 300;
  const cx = 170;
  const cy = 152;
  const R = 92;

  const angleAt = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i: number, frac: number): [number, number] => {
    const ang = angleAt(i);
    return [cx + Math.cos(ang) * R * frac, cy + Math.sin(ang) * R * frac];
  };
  const polyPoints = (fracs: number[]) =>
    fracs.map((f, i) => pt(i, f).map((v) => v.toFixed(1)).join(",")).join(" ");

  const rings = [0.2, 0.4, 0.6, 0.8, 1.0].map((f) => {
    const pts = polyPoints(axes.map(() => f));
    return `<polygon class="radar-ring${f === 1 ? " radar-ring-outer" : ""}" points="${pts}"/>`;
  });

  const spokes = axes.map((_, i) => {
    const [tx, ty] = pt(i, 1);
    return `<line class="radar-spoke" x1="${cx}" y1="${cy}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}"/>`;
  });

  const ticks = [1, 2, 3, 4, 5].map((v) => {
    const y = cy - R * (v / 5);
    return `<text class="radar-tick" x="${cx + 4}" y="${(y + 3).toFixed(1)}">${v}</text>`;
  });

  const hostPoly = rating.host
    ? `<polygon class="radar-host-env" points="${polyPoints(axes.map(() => clamp5(rating.host!.overall) / 5))}"/>`
    : "";

  const hasPenalty = axes.some((a) => a.multiplier < 0.99);
  const rawPoly = hasPenalty
    ? `<polygon class="radar-raw" points="${polyPoints(axes.map((a) => clamp5(a.raw) / 5))}"/>`
    : "";

  const effPoly = `<polygon class="radar-fill radar-fill-${esc(rating.tier ?? "neutral")}" points="${polyPoints(
    axes.map((a) => clamp5(a.score) / 5),
  )}"/>`;

  const dots = axes.map((a, i) => {
    const [dx, dy] = pt(i, clamp5(a.score) / 5);
    return `<circle class="radar-dot radar-dot-${a.colorKey}" cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="4"><title>${esc(a.label)}: ${esc(a.score.toFixed(1))} / 5${a.multiplier < 0.99 ? ` (raw ${a.raw.toFixed(1)}, ×${a.multiplier.toFixed(2)})` : ""}</title></circle>`;
  });

  const labels = axes.map((a, i) => {
    const [lx, ly] = pt(i, 1.24);
    const cos = Math.cos(angleAt(i));
    const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
    const shortLbl = shortLabelFor(rating.kind, a);
    const multTag = a.multiplier < 0.99 ? ` ×${a.multiplier.toFixed(2)}` : "";
    return `<text class="radar-lbl" x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}">${esc(shortLbl)}</text>` +
      `<text class="radar-lbl-val" x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" text-anchor="${anchor}">${esc(a.score.toFixed(1))}${esc(multTag)}</text>`;
  });

  return `<svg class="radar-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Architectural spider chart showing ${esc(String(rating.areaPct))}% weighted fitness area">${rings.join("")}${spokes.join("")}${ticks.join("")}${hostPoly}${rawPoly}${effPoly}${dots.join("")}${labels.join("")}</svg>`;
}

/**
 * Host Engine Envelope comparison SVG: aligns Intrinsic Craft, Host Engine
 * Ceiling, and Global Composite on a shared 0..5 track with a dashed ceiling line.
 */
export function renderHostEnvelopeSvg(rating: LibraryRating, _uid: string): string {
  if (!rating.host) return "";
  const W = 520;
  const labelW = 148;
  const scoreW = 48;
  const trackX = labelW;
  const trackW = W - labelW - scoreW - 6;
  const barH = 14;

  const rows: { label: string; score: number; cls: string; y: number }[] = [
    { label: "Intrinsic craft", score: rating.intrinsic, cls: "env-fill-intrinsic", y: 12 },
    { label: "Host engine envelope", score: rating.host.overall, cls: "env-fill-host", y: 38 },
    { label: "Global composite", score: rating.overall, cls: "env-fill-global", y: 64 },
  ];

  const ticks = [1, 2, 3, 4, 5].map((t) => {
    const tx = trackX + (t / 5) * trackW;
    return `<line class="env-tick" x1="${tx.toFixed(1)}" y1="8" x2="${tx.toFixed(1)}" y2="82"/>`;
  });

  const ceilX = trackX + (clamp5(rating.host.overall) / 5) * trackW;

  const rowSvg = rows.map((r) => {
    const fw = (clamp5(r.score) / 5) * trackW;
    return `<text class="env-lbl" x="${labelW - 10}" y="${r.y + 11}" text-anchor="end">${esc(r.label)}</text>` +
      `<rect class="env-track" x="${trackX}" y="${r.y}" width="${trackW}" height="${barH}" rx="4" ry="4"/>` +
      `<rect class="${r.cls}" x="${trackX}" y="${r.y}" width="${fw.toFixed(1)}" height="${barH}" rx="4" ry="4"/>` +
      `<text class="env-val" x="${trackX + trackW + 10}" y="${r.y + 11}">${esc(r.score.toFixed(1))}</text>`;
  });

  return `<svg class="envelope-svg" viewBox="0 0 ${W} 90" role="img" aria-label="Host envelope comparison: ${esc(rating.intrinsic.toFixed(1))} intrinsic craft in a ${esc(rating.host.overall.toFixed(1))} host engine yields ${esc(rating.overall.toFixed(1))} global composite">${ticks.join("")}${rowSvg.join("")}<line class="env-ceil-line" x1="${ceilX.toFixed(1)}" y1="6" x2="${ceilX.toFixed(1)}" y2="84"/></svg>`;
}

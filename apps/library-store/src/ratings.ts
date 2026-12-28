/**
 * Package-type-aware multi-axis ratings and subdivided 5-star SVG rendering.
 * ZERO inline `style="..."` attributes: clipping uses SVG `<clipPath>` geometry
 * and colors come strictly from CSS classes.
 */
import { esc } from "./html";
import type { LibraryRating, RatingAxis, RatingTier } from "./model";

export const VISUAL_KINDS = new Set(["component", "gui-engine", "visual", "theme"]);

export function isVisualKind(kind: string | undefined): boolean {
  return VISUAL_KINDS.has((kind ?? "").toLowerCase());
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
  default: {
    completeness: "Completeness",
    modernity: "Modernity",
    maintenance: "Maintenance",
  },
};

export function axisLabelsFor(kind: string): { completeness: string; modernity: string; maintenance: string } {
  return AXIS_LABELS[kind] ?? AXIS_LABELS.default;
}

export function tierLabel(tier: RatingTier | null | undefined): string {
  if (tier === "rising") return "New & Rising";
  if (tier === "solid") return "Solid Pick";
  return "";
}

export function normalizeRating(raw: unknown): LibraryRating | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const overall = Number(r.overall);
  if (!Number.isFinite(overall) || overall <= 0) return null;
  const clamped = Math.min(5, Math.max(0, overall));
  const tier = r.tier === "rising" || r.tier === "solid" ? r.tier : null;
  const kind = typeof r.kind === "string" ? r.kind : "component";
  const labels = axisLabelsFor(kind);
  const rawAxes = Array.isArray(r.axes) ? (r.axes as Record<string, unknown>[]) : [];
  const rawScores = (r.scores && typeof r.scores === "object" ? r.scores : {}) as Record<string, unknown>;
  const axes: RatingAxis[] = rawAxes.length
    ? rawAxes
        .map((a) => ({
          key: String(a.key ?? ""),
          label: String(a.label ?? a.key ?? ""),
          score: Math.min(5, Math.max(0, Number(a.score) || 0)),
        }))
        .filter((a) => a.key)
    : (["completeness", "modernity", "maintenance"] as const)
        .filter((k) => Number.isFinite(Number(rawScores[k])))
        .map((k) => ({
          key: k,
          label: labels[k],
          score: Math.min(5, Math.max(0, Number(rawScores[k]) || 0)),
        }));
  return {
    overall: Math.round(clamped * 10) / 10,
    tier,
    axes,
    scores: {
      completeness: Number(rawScores.completeness ?? axes.find((a) => a.key === "completeness")?.score ?? clamped),
      modernity: Number(rawScores.modernity ?? axes.find((a) => a.key === "modernity")?.score ?? clamped),
      maintenance: Number(rawScores.maintenance ?? axes.find((a) => a.key === "maintenance")?.score ?? clamped),
    },
  };
}

export function ratingSummaryTitle(rating: LibraryRating): string {
  const parts = rating.axes.map((a) => `${a.label} ${a.score.toFixed(1)}`);
  const tier = tierLabel(rating.tier);
  return tier ? `${tier} — ${parts.join(" · ")}` : parts.join(" · ");
}

const STAR_PATH =
  "M9 1.2l2.35 4.76 5.25.76-3.8 3.7.9 5.23L9 13.18l-4.7 2.47.9-5.23-3.8-3.7 5.25-.76L9 1.2z";

const STAR_OFFSETS = [0, 20, 40, 60, 80];

/**
 * Render 5 subdivided stars as a crisp inline SVG with zero `style` attributes.
 * Fractionally fills across all 5 stars via a `<clipPath>` rectangle.
 */
export function renderStarsSvg(score: number, uid: string, size: "sm" | "md" = "sm"): string {
  const clamped = Math.min(5, Math.max(0, Number.isFinite(score) ? score : 0));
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

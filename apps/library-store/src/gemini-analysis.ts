/**
 * D1-cached Gemini-powered scoring explanation generator for PackageHub
 * Architectural Analytics axis breakdown pages.
 *
 * Uses strict structured JSON output (`responseSchema`) grounded solely in
 * catalog facts, and gracefully falls back to deterministic rubric analysis
 * when `GEMINI_API_KEY` is unset or the upstream API fails.
 */
import type { AxisBreakdown } from "./analysis";
import type { Env } from "./env";
import { sha256Hex } from "./identity";
import type { LibraryDetails } from "./model";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const PROMPT_VERSION = "v1";
const GEMINI_TIMEOUT_MS = 12000;

export interface CriterionNote {
  criterionId: string;
  note: string;
}

export interface GeminiExplanation {
  source: "gemini" | "gemini-cached" | "fallback";
  model: string;
  summary: string;
  strengths: string[];
  gaps: string[];
  criterionNotes: CriterionNote[];
  recommendation: string;
  generatedAt: string;
  unavailableReason?: "unconfigured" | "error";
}

interface CachedRow {
  model: string;
  summary: string;
  strengths_json: string;
  gaps_json: string;
  criterion_notes_json: string;
  recommendation: string;
  created_at: string;
}

function clampText(v: unknown, maxLen: number): string {
  return String(v ?? "").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function parseStringList(raw: string, maxItems: number, maxLen: number): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => clampText(item, maxLen))
      .filter(Boolean)
      .slice(0, maxItems);
  } catch {
    return [];
  }
}

function parseCriterionNotes(raw: string, validIds: Set<string>): CriterionNote[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: CriterionNote[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const obj = item as { criterionId?: unknown; note?: unknown };
      const id = String(obj.criterionId ?? "").trim();
      const note = clampText(obj.note, 320);
      if (!id || !note || !validIds.has(id) || seen.has(id)) continue;
      seen.add(id);
      out.push({ criterionId: id, note });
    }
    return out;
  } catch {
    return [];
  }
}

function buildFallback(
  breakdown: AxisBreakdown,
  reason: "unconfigured" | "error",
): GeminiExplanation {
  return {
    source: "fallback",
    model: "",
    summary: breakdown.deterministicSummary,
    strengths: breakdown.deterministicStrengths,
    gaps: breakdown.deterministicGaps,
    criterionNotes: [],
    recommendation: breakdown.deterministicRecommendation,
    generatedAt: new Date().toISOString(),
    unavailableReason: reason,
  };
}

export async function computeAnalysisInputHash(
  lib: LibraryDetails,
  breakdown: AxisBreakdown,
): Promise<string> {
  const payload = {
    v: PROMPT_VERSION,
    id: lib.id,
    rev: lib.revision,
    kind: lib.kind,
    summary: lib.summary,
    axis: breakdown.axis,
    modifiers: breakdown.axisModifiers,
    capabilities: lib.rating?.capabilities ?? [],
    host: lib.rating?.host ?? null,
    takeaway: lib.rating?.takeaway ?? "",
    caveats: lib.rating?.caveats ?? [],
    criteria: breakdown.criteria.map((c) => c.id),
  };
  return sha256Hex(new TextEncoder().encode(JSON.stringify(payload)));
}

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: {
      type: "STRING",
      description: "2-3 concise sentences explaining the exact raw score, penalty multiplier, effective score, and weighted contribution for this axis.",
    },
    strengths: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "Up to 4 short bullet points grounded strictly in the supplied facts.",
    },
    gaps: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "Up to 4 short bullet points describing trade-offs, penalties, or caveats affecting this axis.",
    },
    criterionNotes: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          criterionId: { type: "STRING" },
          note: { type: "STRING" },
        },
        required: ["criterionId", "note"],
      },
      description: "One concise sentence per breakout criterionId explaining how the supplied facts relate to that criterion.",
    },
    recommendation: {
      type: "STRING",
      description: "1-2 sentences giving practical adoption guidance for developers weighing this axis.",
    },
  },
  required: ["summary", "strengths", "gaps", "criterionNotes", "recommendation"],
};

const SYSTEM_INSTRUCTION =
  "You are a technical software architecture analyst writing concise scoring explanations for PackageHub Library Store. " +
  "Use ONLY the structured catalog data provided by the user. Do not invent version numbers, benchmarks, star counts, or external facts. " +
  "Explain why the library received its exact raw score, weight multiplier, effective score, and weighted contribution on this axis, " +
  "and tie each criterionNote strictly to its matching criterionId. Keep tone factual, crisp, and plain-spoken without hype or Markdown.";

function sanitizeGeminiPayload(
  rawText: string,
  validIds: Set<string>,
  breakdown: AxisBreakdown,
): Omit<GeminiExplanation, "source" | "model" | "generatedAt" | "unavailableReason"> | null {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return null;
  }
  const summary = clampText(parsed.summary, 600);
  if (!summary) return null;
  const strengths = Array.isArray(parsed.strengths)
    ? parsed.strengths.map((s) => clampText(s, 240)).filter(Boolean).slice(0, 4)
    : [];
  const gaps = Array.isArray(parsed.gaps)
    ? parsed.gaps.map((s) => clampText(s, 240)).filter(Boolean).slice(0, 4)
    : [];
  const criterionNotes = parseCriterionNotes(JSON.stringify(parsed.criterionNotes ?? []), validIds);
  const recommendation = clampText(parsed.recommendation, 450) || breakdown.deterministicRecommendation;
  return {
    summary,
    strengths: strengths.length ? strengths : breakdown.deterministicStrengths,
    gaps: gaps.length ? gaps : breakdown.deterministicGaps,
    criterionNotes,
    recommendation,
  };
}

export async function getOrGenerateAxisExplanation(
  env: Env,
  lib: LibraryDetails,
  breakdown: AxisBreakdown,
  opts?: { forceRefresh?: boolean },
): Promise<GeminiExplanation> {
  const inputHash = await computeAnalysisInputHash(lib, breakdown);
  const model = (env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
  const validIds = new Set(breakdown.criteria.map((c) => c.id));

  if (!opts?.forceRefresh) {
    try {
      const cached = await env.DB
        .prepare(
          `SELECT model, summary, strengths_json, gaps_json, criterion_notes_json, recommendation, created_at
           FROM analysis_explanations
           WHERE library_id = ?1 AND axis_key = ?2 AND input_hash = ?3`,
        )
        .bind(lib.id, breakdown.axis.key, inputHash)
        .first<CachedRow>();
      if (cached && cached.summary) {
        return {
          source: "gemini-cached",
          model: cached.model || model,
          summary: cached.summary,
          strengths: parseStringList(cached.strengths_json, 4, 240),
          gaps: parseStringList(cached.gaps_json, 4, 240),
          criterionNotes: parseCriterionNotes(cached.criterion_notes_json, validIds),
          recommendation: cached.recommendation || breakdown.deterministicRecommendation,
          generatedAt: cached.created_at,
        };
      }
    } catch {
      // Table may not be migrated yet in an older DB; proceed cleanly.
    }
  }

  const apiKey = env.GEMINI_API_KEY?.trim() ?? "";
  if (!apiKey) {
    return buildFallback(breakdown, "unconfigured");
  }

  const context = {
    library: {
      id: lib.id,
      name: lib.name,
      ecosystem: lib.ecosystem,
      kind: lib.kind,
      summary: lib.summary,
      latestVersion: lib.latestVersion,
      license: lib.license,
      ratingTier: lib.rating?.tier ?? null,
      overallGlobalScore: lib.rating?.overall ?? null,
      intrinsicScore: lib.rating?.intrinsic ?? null,
      fitnessAreaPct: lib.rating?.areaPct ?? null,
      rawAreaPct: lib.rating?.rawAreaPct ?? null,
      confidence: lib.rating?.confidence ?? "",
      reviewed: lib.rating?.reviewed ?? "",
      hostEnvelope: lib.rating?.host ?? null,
      takeaway: lib.rating?.takeaway ?? "",
      caveats: lib.rating?.caveats ?? [],
      capabilities: lib.rating?.capabilities ?? [],
    },
    axis: {
      key: breakdown.axis.key,
      label: breakdown.axis.label,
      rawScore: breakdown.axis.raw,
      multiplier: breakdown.axis.multiplier,
      effectiveScore: breakdown.axis.score,
      weightPct: breakdown.weightPct,
      weightedContribution: breakdown.weightedContribution,
      maxContribution: breakdown.maxContribution,
      band: breakdown.band.label,
      appliedModifiers: breakdown.axisModifiers,
      rubricSummary: breakdown.rubric.summary,
    },
    criteria: breakdown.criteria.map((c) => ({
      criterionId: c.id,
      title: c.title,
      whatItMeasures: c.whatItMeasures,
      highBar: c.highBar,
      penaltySignal: c.penaltySignal,
      matchedCapabilities: c.matchedCapabilities,
      matchedModifiers: c.matchedModifiers,
    })),
  };

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: JSON.stringify(context) }],
          },
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1536,
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    });
    if (!res.ok) {
      return buildFallback(breakdown, "error");
    }
    const body = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = (body.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    if (!text) {
      return buildFallback(breakdown, "error");
    }
    const sanitized = sanitizeGeminiPayload(text, validIds, breakdown);
    if (!sanitized) {
      return buildFallback(breakdown, "error");
    }
    const now = new Date().toISOString();
    try {
      await env.DB
        .prepare(
          `INSERT INTO analysis_explanations
             (library_id, axis_key, input_hash, model, summary, strengths_json, gaps_json, criterion_notes_json, recommendation, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
           ON CONFLICT(library_id, axis_key) DO UPDATE SET
             input_hash = excluded.input_hash,
             model = excluded.model,
             summary = excluded.summary,
             strengths_json = excluded.strengths_json,
             gaps_json = excluded.gaps_json,
             criterion_notes_json = excluded.criterion_notes_json,
             recommendation = excluded.recommendation,
             created_at = excluded.created_at`,
        )
        .bind(
          lib.id,
          breakdown.axis.key,
          inputHash,
          model,
          sanitized.summary,
          JSON.stringify(sanitized.strengths),
          JSON.stringify(sanitized.gaps),
          JSON.stringify(sanitized.criterionNotes),
          sanitized.recommendation,
          now,
        )
        .run();
    } catch {
      // Cache write failure should not prevent returning the generated explanation.
    }
    return {
      source: "gemini",
      model,
      ...sanitized,
      generatedAt: now,
    };
  } catch {
    return buildFallback(breakdown, "error");
  }
}

import { buildAxisBreakdown, isAxisKey } from "./analysis";
import {
  allLibraries,
  catalogRevision,
  changesSince,
  getLibrary,
  getLibraryReadme,
  listCollections,
  listEcosystems,
  listPublishers,
  listTags,
  normalizeScope,
  normalizeSort,
  searchLibraries,
} from "./db";
import { ID_PATTERN } from "./deeplink";
import type { Env } from "./env";
import { getOrGenerateAxisExplanation } from "./gemini-analysis";
import { parseAcceptLanguage, resolveReadmeVariant } from "./readme-i18n";

export const API_BASE = "/api/catalog/v1";
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 24;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "If-None-Match, Content-Type",
  "Access-Control-Expose-Headers": "ETag",
  "Access-Control-Max-Age": "86400",
};

export function apiError(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
  });
}

async function etagFor(body: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  const hex = [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `"${hex}"`;
}

export async function jsonResponse(req: Request, data: unknown, maxAge = 300, extraHeaders?: Record<string, string>): Promise<Response> {
  const body = JSON.stringify(data);
  const etag = await etagFor(body);
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    ETag: etag,
    "Cache-Control": `public, max-age=${maxAge}`,
    ...CORS,
    ...extraHeaders,
  };
  // Cloudflare weakens the ETag (W/"...") when it compresses the body, so compare without the W/ prefix.
  const inm = req.headers.get("If-None-Match");
  if (inm && inm.split(",").map((s) => s.trim().replace(/^W\//, "")).includes(etag)) return new Response(null, { status: 304, headers });
  return new Response(req.method === "HEAD" ? null : body, { status: 200, headers });
}

function decodeCursor(cursor: string | null): number {
  if (!cursor) return 0;
  try {
    const m = /^o:(\d+)$/.exec(atob(cursor));
    return m ? Number(m[1]) : 0;
  } catch {
    return 0;
  }
}

function encodeCursor(offset: number): string {
  return btoa(`o:${offset}`);
}

function param(url: URL, name: string): string | undefined {
  const v = url.searchParams.get(name)?.trim();
  return v ? v.slice(0, 200) : undefined;
}

export async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET" && req.method !== "HEAD") {
    return apiError(405, "method-not-allowed", "The catalog read API accepts GET and HEAD. Registration is not open yet.");
  }
  const path = url.pathname.slice(API_BASE.length).replace(/\/+$/, "") || "/";
  const db = env.DB;

  if (path === "/") {
    return jsonResponse(req, {
      name: "PackageHub catalog API",
      version: 1,
      revision: await catalogRevision(db),
      docs: `${env.DOCS_URL}/catalog-api/`,
      endpoints: [
        "/ecosystems",
        "/collections",
        "/tags",
        "/publishers",
        "/libraries",
        "/libraries/{id}",
        "/libraries/{id}/analytics/{axis}",
        "/libraries/{id}/readme",
        "/libraries/{id}/related",
        "/libraries/{id}/demo",
        "/libraries/{id}/download",
        "/snapshot",
        "/changes?since=",
      ],
    });
  }
  if (path === "/ecosystems") return jsonResponse(req, await listEcosystems(db));
  if (path === "/collections") return jsonResponse(req, await listCollections(db, param(url, "ecosystem")));
  if (path === "/tags") return jsonResponse(req, await listTags(db, param(url, "ecosystem")));
  if (path === "/publishers") return jsonResponse(req, await listPublishers(db));
  if (path === "/libraries") {
    const limit = Math.min(MAX_LIMIT, Math.max(1, Number(param(url, "limit") ?? DEFAULT_LIMIT) || DEFAULT_LIMIT));
    const offset = decodeCursor(url.searchParams.get("cursor"));
    const sort = normalizeSort(param(url, "sort"));
    const scope = normalizeScope(param(url, "scope"));
    const { items, total } = await searchLibraries(db, {
      ecosystem: param(url, "ecosystem"),
      collection: param(url, "collection"),
      tag: param(url, "tag"),
      publisher: param(url, "publisher"),
      kind: param(url, "kind"),
      sort,
      scope,
      q: param(url, "q"),
      offset,
      limit,
    });
    const next = offset + items.length < total ? encodeCursor(offset + items.length) : null;
    return jsonResponse(req, { items, total, nextCursor: next, revision: await catalogRevision(db) });
  }
  if (path === "/snapshot") {
    const [ecosystems, collections, publishers, libraries, revision] = await Promise.all([
      listEcosystems(db),
      listCollections(db),
      listPublishers(db),
      allLibraries(db, env.SITE_URL),
      catalogRevision(db),
    ]);
    return jsonResponse(req, { revision, ecosystems, collections, publishers, libraries }, 900);
  }
  if (path === "/changes") {
    const since = param(url, "since") ?? "0";
    if (!/^\d+$/.test(since)) return apiError(400, "bad-request", "since must be a revision number from an earlier response.");
    return jsonResponse(req, { since, revision: await catalogRevision(db), ...(await changesSince(db, since)) }, 60);
  }

  const analyticsMatch = /^\/libraries\/([^/]+)\/analytics\/([^/]+)$/.exec(path);
  if (analyticsMatch) {
    const id = decodeURIComponent(analyticsMatch[1]);
    const axisKey = decodeURIComponent(analyticsMatch[2]);
    if (!ID_PATTERN.test(id)) return apiError(404, "not-found", `No library with id "${id}".`);
    if (!isAxisKey(axisKey)) return apiError(404, "not-found", `Unknown analytics axis "${axisKey}".`);
    const lib = await getLibrary(db, id, env.SITE_URL);
    if (!lib || !lib.rating) return apiError(404, "not-found", `No analytics found for library "${id}".`);
    const breakdown = buildAxisBreakdown(lib, axisKey);
    if (!breakdown) return apiError(404, "not-found", `No "${axisKey}" axis found for library "${id}".`);
    const explanation = await getOrGenerateAxisExplanation(env, lib, breakdown, {
      forceRefresh: url.searchParams.get("refresh") === "1",
    });
    const isErr = explanation.source === "fallback" && explanation.unavailableReason === "error";
    return jsonResponse(
      req,
      {
        libraryId: lib.id,
        libraryName: lib.name,
        kind: lib.rating.kind || lib.kind,
        axis: breakdown.axis,
        weightPct: breakdown.weightPct,
        weightedContribution: breakdown.weightedContribution,
        maxContribution: breakdown.maxContribution,
        band: breakdown.band,
        rubric: breakdown.rubric,
        criteria: breakdown.criteria,
        modifiers: breakdown.axisModifiers,
        host: lib.rating.host,
        explanation,
      },
      isErr ? 0 : 300,
      isErr ? { "Cache-Control": "no-store" } : undefined,
    );
  }

  const m = /^\/libraries\/([^/]+)(?:\/(related|demo|download|readme))?$/.exec(path);
  if (m) {
    const id = decodeURIComponent(m[1]);
    if (!ID_PATTERN.test(id)) return apiError(404, "not-found", `No library with id "${id}".`);
    const lib = await getLibrary(db, id, env.SITE_URL);
    if (!lib) return apiError(404, "not-found", `No library with id "${id}".`);
    if (!m[2]) return jsonResponse(req, lib);
    if (m[2] === "related") return jsonResponse(req, lib.related);
    if (m[2] === "readme") {
      if (!lib.readmes.length) return apiError(404, "not-found", `${lib.name} has no README indexed.`);
      const requested = param(url, "lang") ?? null;
      const prefs = [...(requested ? [requested] : []), ...parseAcceptLanguage(req.headers.get("Accept-Language"))];
      const match = resolveReadmeVariant(lib.readmes, prefs);
      if (!match) return apiError(404, "not-found", `${lib.name} has no README indexed.`);
      const row = await getLibraryReadme(db, lib.id, match.variant.path);
      if (!row) return apiError(404, "not-found", `README file "${match.variant.path}" is missing for ${lib.name}.`);
      const extra = !requested && lib.readmes.length > 1 ? { Vary: "Accept-Language" } : undefined;
      return jsonResponse(
        req,
        {
          libraryId: lib.id,
          requested,
          resolved: match.variant,
          matchedRequested: requested ? match.matchedRequested : true,
          content: row.content,
          available: lib.readmes,
        },
        300,
        extra,
      );
    }
    if (m[2] === "demo") {
      return lib.demoRun ? jsonResponse(req, lib.demoRun) : apiError(404, "not-found", `${lib.name} declares no runnable demo.`);
    }
    const version = param(url, "version");
    const target = version ? lib.versions.find((v) => v.version === version)?.download : lib.download?.url;
    if (!target) return apiError(404, "not-found", version ? `No download for ${lib.name} ${version}.` : `${lib.name} has no download.`);
    return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "public, max-age=300", ...CORS } });
  }
  return apiError(404, "not-found", `Unknown catalog endpoint ${path}.`);
}

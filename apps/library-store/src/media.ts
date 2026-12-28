/**
 * Edge-cached, SSRF-safe proxy for embedded README images (`/media/img/:hash`)
 * and passively cached publisher organization icons (`/media/org-icon/:id`).
 *
 * Security invariants:
 * - Only fetches URLs indexed in D1 (`readme_images` or `publishers`).
 * - Rejects non-http(s) schemes and private/loopback/metadata IP ranges or `.local` hosts.
 * - For Identity (`/.well-known/identity.json`) icons, verifies lowercase hex SHA-256.
 * - Verifies response status, content length, and image MIME type.
 * - Serves SVGs with a restrictive `sandbox` CSP so embedded scripts can never run.
 */
import type { Env } from "./env";
import { resolveIdentitySlot, sha256Hex, validateIdentityDoc } from "./identity";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_ORG_ICON_BYTES = 512 * 1024;
const MAX_IDENTITY_BYTES = 256 * 1024;
const MAX_PREVIEW_BYTES = 2 * 1024 * 1024;
const MAX_PREVIEW_D1_BYTES = 1024 * 1024;
const HASH_RE = /^[0-9a-f]{24}$/;
const PUBLISHER_ID_RE = /^[a-z0-9][a-z0-9._-]{0,79}$/i;
const CACHE_CONTROL = "public, max-age=86400, stale-while-revalidate=604800";
const PREVIEW_CACHE_CONTROL = "public, max-age=604800, stale-while-revalidate=2592000";

const EXT_MIME: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".bmp": "image/bmp",
};

/** Compute deterministic 24-hex-char SHA-256 hash matching `scripts/seed.mjs`. */
export async function readmeImageHash(url: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url));
  return [...new Uint8Array(digest)]
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function isDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (h === "::1" || h === "0.0.0.0" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80:")) return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

function inferImageContentType(rawType: string | null, url: URL): string | null {
  const normalized = (rawType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalized.startsWith("image/")) {
    return normalized === "image/svg" ? "image/svg+xml" : normalized;
  }
  if (
    normalized === "text/html" ||
    normalized === "application/xhtml+xml" ||
    normalized === "application/javascript" ||
    normalized === "text/javascript" ||
    normalized === "application/json"
  ) {
    return null;
  }
  const lowerPath = url.pathname.toLowerCase();
  for (const [ext, mime] of Object.entries(EXT_MIME)) {
    if (lowerPath.endsWith(ext)) return mime;
  }
  if (normalized === "application/xml" || normalized === "text/xml") return "image/svg+xml";
  if (/\/badge\b/i.test(lowerPath) && (!normalized || normalized === "application/octet-stream")) return "image/svg+xml";
  return null;
}

function sniffSvg(body: ArrayBuffer): boolean {
  const head = new TextDecoder().decode(body.slice(0, 256)).trimStart().toLowerCase();
  return head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"));
}

function imageHeaders(contentType: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Cache-Control": CACHE_CONTROL,
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
    ...extra,
  };
  if (contentType === "image/svg+xml") {
    headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
  }
  return headers;
}

export async function handleMediaImage(
  req: Request,
  env: Env,
  hash: string,
  ctx?: ExecutionContext,
): Promise<Response> {
  if (!HASH_RE.test(hash)) {
    return new Response("Not found", { status: 404 });
  }

  const row = await env.DB.prepare("SELECT url FROM readme_images WHERE hash = ?1")
    .bind(hash)
    .first<{ url: string }>();
  if (!row?.url) {
    return new Response("Not found", { status: 404 });
  }

  let target: URL;
  try {
    target = new URL(row.url);
  } catch {
    return new Response("Bad upstream URL", { status: 502 });
  }
  if ((target.protocol !== "https:" && target.protocol !== "http:") || isDisallowedHost(target.hostname)) {
    return new Response("Forbidden upstream URL", { status: 403 });
  }

  const cache = typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined;
  const cacheKey = new Request(`https://packagehub.dev/media/img/${hash}`, { method: "GET" });
  if (cache && req.method === "GET") {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  let upstream: Response;
  try {
    upstream = await fetch(target.toString(), {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "PackageHub-Image-Proxy/1.0 (+https://packagehub.dev)",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      },
    });
  } catch {
    return new Response("Upstream image fetch failed", { status: 502 });
  }

  if (!upstream.ok) {
    return new Response("Upstream image unavailable", { status: upstream.status === 404 ? 404 : 502 });
  }

  const clHeader = upstream.headers.get("Content-Length");
  if (clHeader && Number(clHeader) > MAX_IMAGE_BYTES) {
    return new Response("Image too large", { status: 413 });
  }

  let contentType = inferImageContentType(upstream.headers.get("Content-Type"), target);
  const body = await upstream.arrayBuffer();
  if (body.byteLength > MAX_IMAGE_BYTES) {
    return new Response("Image too large", { status: 413 });
  }

  if (!contentType && sniffSvg(body)) contentType = "image/svg+xml";
  if (!contentType) {
    return new Response("Unsupported media type", { status: 415 });
  }

  const res = new Response(req.method === "HEAD" ? null : body, { status: 200, headers: imageHeaders(contentType) });
  if (cache && req.method === "GET") {
    const cacheable = res.clone();
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(cache.put(cacheKey, cacheable));
    else await cache.put(cacheKey, cacheable);
  }
  return res;
}

interface PublisherIconRow {
  id: string;
  icon_source_kind: string;
  icon_source_url: string;
  icon_resolved_url: string;
  identity_pin_json: string;
}

async function fetchSafeIcon(
  rawUrl: string,
  expectedSha256?: string,
): Promise<{ body: ArrayBuffer; contentType: string; sha256: string } | { error: string; status: number }> {
  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    return { error: "Bad upstream icon URL", status: 502 };
  }
  if ((target.protocol !== "https:" && target.protocol !== "http:") || isDisallowedHost(target.hostname)) {
    return { error: "Forbidden upstream icon URL", status: 403 };
  }
  let res: Response;
  try {
    res = await fetch(target.toString(), {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "PackageHub-OrgIcon-Proxy/1.0 (+https://packagehub.dev/icons#org-icons)",
        Accept: "image/svg+xml,image/png,image/webp,image/avif,image/*,*/*;q=0.5",
      },
    });
  } catch {
    return { error: "Upstream icon fetch failed", status: 502 };
  }
  if (!res.ok) return { error: "Upstream icon unavailable", status: res.status === 404 ? 404 : 502 };
  const clHeader = res.headers.get("Content-Length");
  if (clHeader && Number(clHeader) > MAX_ORG_ICON_BYTES) {
    return { error: "Icon too large", status: 413 };
  }
  const body = await res.arrayBuffer();
  if (body.byteLength > MAX_ORG_ICON_BYTES) return { error: "Icon too large", status: 413 };
  let contentType = inferImageContentType(res.headers.get("Content-Type"), new URL(res.url || target.toString()));
  if (!contentType && sniffSvg(body)) contentType = "image/svg+xml";
  if (!contentType) return { error: "Unsupported icon media type", status: 415 };

  const actualSha = await sha256Hex(body);
  if (expectedSha256 && actualSha !== expectedSha256.toLowerCase()) {
    return { error: "Identity SHA-256 mismatch", status: 502 };
  }
  return { body, contentType, sha256: actualSha };
}

/**
 * Passively fetch, verify (for Identity manifests), and edge-cache a publisher's
 * official organization icon from D1 `publishers` (`/media/org-icon/:id`).
 */
export async function handleOrgIcon(
  req: Request,
  env: Env,
  publisherId: string,
  ctx?: ExecutionContext,
): Promise<Response> {
  if (!PUBLISHER_ID_RE.test(publisherId)) {
    return new Response("Not found", { status: 404 });
  }
  const row = await env.DB.prepare(
    "SELECT id, icon_source_kind, icon_source_url, icon_resolved_url, identity_pin_json FROM publishers WHERE id = ?1",
  )
    .bind(publisherId)
    .first<PublisherIconRow>();
  if (!row || (!row.icon_source_url && !row.icon_resolved_url)) {
    return new Response("Not found", { status: 404 });
  }

  const cache = typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined;
  const cacheKey = new Request(`https://packagehub.dev/media/org-icon/${encodeURIComponent(publisherId)}`, {
    method: "GET",
  });
  if (cache && req.method === "GET") {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  let pinSha: string | undefined;
  let pinRole = "mark";
  if (row.identity_pin_json && row.identity_pin_json !== "null") {
    try {
      const pin = JSON.parse(row.identity_pin_json) as { sha256?: string; role?: string };
      if (typeof pin.sha256 === "string" && /^[0-9a-f]{64}$/i.test(pin.sha256)) pinSha = pin.sha256.toLowerCase();
      if (typeof pin.role === "string" && pin.role) pinRole = pin.role;
    } catch {}
  }

  let fetched: { body: ArrayBuffer; contentType: string; sha256: string } | { error: string; status: number } | null = null;
  let resolvedVia = row.icon_source_kind || "url";

  if (row.icon_source_kind === "identity" && row.icon_source_url) {
    let manifestUrl: URL;
    try {
      manifestUrl = new URL(row.icon_source_url);
    } catch {
      return new Response("Bad identity manifest URL", { status: 502 });
    }
    if (manifestUrl.protocol !== "https:" || isDisallowedHost(manifestUrl.hostname)) {
      return new Response("Forbidden identity manifest URL", { status: 403 });
    }
    try {
      const mRes = await fetch(manifestUrl.toString(), {
        method: "GET",
        redirect: "follow",
        headers: {
          "User-Agent": "PackageHub-Identity-Resolver/1.0 (+https://packagehub.dev/icons#org-icons)",
          Accept: "application/json",
        },
      });
      if (mRes.ok) {
        const mText = await mRes.text();
        if (mText.length <= MAX_IDENTITY_BYTES) {
          const parsed = JSON.parse(mText);
          const validated = validateIdentityDoc(parsed);
          if (validated.ok) {
            const slot = resolveIdentitySlot(validated.doc, { role: pinRole, colorway: "full" });
            if (slot.ok) {
              fetched = await fetchSafeIcon(slot.variant.url, slot.variant.sha256);
              if ("body" in fetched) resolvedVia = "identity";
            } else {
              fetched = { error: `Identity resolution failed: ${slot.error}`, status: 502 };
            }
          } else {
            fetched = { error: `Invalid identity manifest: ${validated.error}`, status: 502 };
          }
        }
      }
    } catch {
      // Fall through to fallback below when manifest endpoint is temporarily unreachable.
    }
    // Only fall back when the manifest fetch itself failed (not on an explicit SHA-256 mismatch).
    const isHashMismatch = fetched && "error" in fetched && fetched.error.includes("SHA-256 mismatch");
    if ((!fetched || "error" in fetched) && !isHashMismatch && row.icon_resolved_url) {
      const fallback = await fetchSafeIcon(row.icon_resolved_url, pinSha);
      if ("body" in fallback) {
        fetched = fallback;
        resolvedVia = "identity-fallback";
      }
    }
  } else {
    const directUrl = row.icon_resolved_url || row.icon_source_url;
    fetched = await fetchSafeIcon(directUrl);
  }

  if (!fetched || "error" in fetched) {
    return new Response(fetched?.error ?? "Icon unavailable", { status: fetched?.status ?? 502 });
  }

  const res = new Response(req.method === "HEAD" ? null : fetched.body, {
    status: 200,
    headers: imageHeaders(fetched.contentType, {
      "X-Icon-Source": resolvedVia,
      "X-Icon-SHA256": fetched.sha256,
    }),
  });
  if (cache && req.method === "GET") {
    const cacheable = res.clone();
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(cache.put(cacheKey, cacheable));
    else await cache.put(cacheKey, cacheable);
  }
  return res;
}

interface PreviewCacheRow {
  source_url: string;
  source_hash: string;
  content_type: string;
  width: number;
  height: number;
  bytes: ArrayBuffer | Uint8Array | number[] | null;
  static_path: string;
}

function toUint8Array(raw: PreviewCacheRow["bytes"]): Uint8Array | null {
  if (!raw) return null;
  if (raw instanceof Uint8Array) return raw.byteLength > 0 ? raw : null;
  if (raw instanceof ArrayBuffer) return raw.byteLength > 0 ? new Uint8Array(raw) : null;
  if (Array.isArray(raw) && raw.length > 0) return new Uint8Array(raw);
  return null;
}

const PREVIEW_TIERS = [264, 320, 400, 520, 640, 960];

function resolvePreviewTier(rawW: string | null): number {
  const n = Number(rawW);
  if (!Number.isFinite(n) || n <= 0) return 640;
  for (const tier of PREVIEW_TIERS) {
    if (n <= tier) return tier;
  }
  return PREVIEW_TIERS[PREVIEW_TIERS.length - 1];
}

/**
 * Serve and automatically cache downsized card preview thumbnails (`/media/preview/:id`).
 * Supports `?w=` snapped to resting-lanczos tiers (`264, 320, 400, 520, 640, 960`).
 * Checks Cloudflare Edge Cache -> D1 `preview_cache` (for default 640w BLOB or static redirect) ->
 * upstream screenshot (SSRF-checked, fetched with Cloudflare image resize hints, and persisted in D1 for 640w).
 */
export async function handleCardPreview(
  req: Request,
  env: Env,
  libraryId: string,
  ctx?: ExecutionContext,
): Promise<Response> {
  if (!PUBLISHER_ID_RE.test(libraryId)) {
    return new Response("Not found", { status: 404 });
  }

  const reqUrl = new URL(req.url);
  const tierW = resolvePreviewTier(reqUrl.searchParams.get("w"));
  const tierH = Math.max(1, Math.round((tierW * 440) / 640));
  const isDefaultTier = tierW === 640;

  const cache = typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined;
  const cacheKeyUrl = isDefaultTier
    ? `https://packagehub.dev/media/preview/${encodeURIComponent(libraryId)}`
    : `https://packagehub.dev/media/preview/${encodeURIComponent(libraryId)}?w=${tierW}`;
  const cacheKey = new Request(cacheKeyUrl, { method: "GET" });
  if (cache && req.method === "GET") {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  const cached = await env.DB.prepare(
    "SELECT source_url, source_hash, content_type, width, height, bytes, static_path FROM preview_cache WHERE library_id = ?1",
  )
    .bind(libraryId)
    .first<PreviewCacheRow>();

  if (cached) {
    if (isDefaultTier) {
      const blob = toUint8Array(cached.bytes);
      if (blob) {
        const bodyCopy = new Uint8Array(blob.byteLength);
        bodyCopy.set(blob);
        const res = new Response(req.method === "HEAD" ? null : bodyCopy, {
          status: 200,
          headers: {
            "Content-Type": cached.content_type || "image/webp",
            "Cache-Control": PREVIEW_CACHE_CONTROL,
            "X-Content-Type-Options": "nosniff",
            "Access-Control-Allow-Origin": "*",
            "X-Preview-Cache": "d1",
          },
        });
        if (cache && req.method === "GET") {
          const cacheable = res.clone();
          if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(cache.put(cacheKey, cacheable));
          else await cache.put(cacheKey, cacheable);
        }
        return res;
      }
    }
    if (cached.static_path && cached.static_path.startsWith("/")) {
      return new Response(null, {
        status: 302,
        headers: { Location: cached.static_path, "Cache-Control": "public, max-age=3600" },
      });
    }
  }

  const libRow = await env.DB.prepare("SELECT screenshots_json FROM libraries WHERE id = ?1")
    .bind(libraryId)
    .first<{ screenshots_json: string }>();
  if (!libRow?.screenshots_json) return new Response("Not found", { status: 404 });

  let firstShot: { url?: string; width?: number; height?: number } | undefined;
  try {
    const parsed = JSON.parse(libRow.screenshots_json);
    if (Array.isArray(parsed)) firstShot = parsed.find((s) => s && typeof s.url === "string" && s.url);
  } catch {}
  if (!firstShot?.url) return new Response("Not found", { status: 404 });

  if (firstShot.url.startsWith("/")) {
    return new Response(null, {
      status: 302,
      headers: { Location: firstShot.url, "Cache-Control": "public, max-age=3600" },
    });
  }

  let target: URL;
  try {
    target = new URL(firstShot.url);
  } catch {
    return new Response("Bad upstream screenshot URL", { status: 502 });
  }
  if ((target.protocol !== "https:" && target.protocol !== "http:") || isDisallowedHost(target.hostname)) {
    return new Response("Forbidden upstream screenshot URL", { status: 403 });
  }

  let upstream: Response;
  try {
    const init: RequestInit & { cf?: Record<string, unknown> } = {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "PackageHub-Preview-Proxy/1.0 (+https://packagehub.dev)",
        Accept: "image/webp,image/avif,image/png,image/*,*/*;q=0.5",
      },
      cf: {
        image: { width: tierW, height: tierH, fit: "cover", gravity: "top", format: "webp", quality: 88 },
      },
    };
    upstream = await fetch(target.toString(), init);
  } catch {
    return new Response("Upstream screenshot fetch failed", { status: 502 });
  }

  if (!upstream.ok) {
    return new Response("Upstream screenshot unavailable", { status: upstream.status === 404 ? 404 : 502 });
  }
  const clHeader = upstream.headers.get("Content-Length");
  if (clHeader && Number(clHeader) > MAX_PREVIEW_BYTES) {
    return new Response("Preview too large", { status: 413 });
  }

  const body = await upstream.arrayBuffer();
  if (body.byteLength > MAX_PREVIEW_BYTES) {
    return new Response("Preview too large", { status: 413 });
  }
  let contentType = inferImageContentType(upstream.headers.get("Content-Type"), new URL(upstream.url || target.toString()));
  if (!contentType && sniffSvg(body)) contentType = "image/svg+xml";
  if (!contentType) return new Response("Unsupported preview media type", { status: 415 });

  if (isDefaultTier && body.byteLength <= MAX_PREVIEW_D1_BYTES) {
    const sourceHash = (await sha256Hex(target.toString().length ? new TextEncoder().encode(target.toString()) : body)).slice(0, 24);
    const bytes = new Uint8Array(body);
    await env.DB.prepare(
      `INSERT OR REPLACE INTO preview_cache (library_id, source_url, source_hash, content_type, width, height, bytes, static_path, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, '', ?8)`,
    )
      .bind(
        libraryId,
        target.toString(),
        sourceHash,
        contentType,
        Number(firstShot.width) || 640,
        Number(firstShot.height) || 400,
        bytes,
        new Date().toISOString(),
      )
      .run();
  }

  const res = new Response(req.method === "HEAD" ? null : body, {
    status: 200,
    headers: {
      ...imageHeaders(contentType, { "X-Preview-Cache": isDefaultTier ? "auto-cached" : `tier-${tierW}` }),
      "Cache-Control": PREVIEW_CACHE_CONTROL,
    },
  });
  if (cache && req.method === "GET") {
    const cacheable = res.clone();
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(cache.put(cacheKey, cacheable));
    else await cache.put(cacheKey, cacheable);
  }
  return res;
}

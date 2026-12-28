/**
 * Edge-cached, SSRF-safe proxy for embedded README images (`/media/img/:hash`).
 *
 * Security invariants:
 * - Only fetches URLs indexed in D1 `readme_images` by the catalog seeder.
 * - Rejects non-http(s) schemes and private/loopback/metadata IP ranges or `.local` hosts.
 * - Verifies response status, content length (<= 10 MiB), and image MIME type.
 * - Serves SVGs with a restrictive `sandbox` CSP so embedded scripts can never run.
 */
import type { Env } from "./env";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const HASH_RE = /^[0-9a-f]{24}$/;
const CACHE_CONTROL = "public, max-age=86400, stale-while-revalidate=604800";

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

function isDisallowedHost(hostname: string): boolean {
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
  if (normalized === "text/html" || normalized === "application/xhtml+xml" || normalized === "application/javascript" || normalized === "text/javascript" || normalized === "application/json") {
    return null;
  }
  const lowerPath = url.pathname.toLowerCase();
  for (const [ext, mime] of Object.entries(EXT_MIME)) {
    if (lowerPath.endsWith(ext)) return mime;
  }
  // SVG badges (e.g. shields.io or GitHub Actions badge URLs without .svg extension) occasionally send text/plain or empty.
  if (normalized === "application/xml" || normalized === "text/xml") return "image/svg+xml";
  if (/\/badge\b/i.test(lowerPath) && (!normalized || normalized === "application/octet-stream")) return "image/svg+xml";
  return null;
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

  if (!contentType) {
    // Last-resort sniff for XML/SVG payloads lacking a proper Content-Type header.
    const head = new TextDecoder().decode(body.slice(0, 256)).trimStart().toLowerCase();
    if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) {
      contentType = "image/svg+xml";
    }
  }
  if (!contentType) {
    return new Response("Unsupported media type", { status: 415 });
  }

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Cache-Control": CACHE_CONTROL,
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
  };
  if (contentType === "image/svg+xml") {
    headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
  }

  const res = new Response(req.method === "HEAD" ? null : body, { status: 200, headers });
  if (cache && req.method === "GET") {
    const cacheable = res.clone();
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(cache.put(cacheKey, cacheable));
    } else {
      await cache.put(cacheKey, cacheable);
    }
  }
  return res;
}

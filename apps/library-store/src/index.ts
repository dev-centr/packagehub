import { API_BASE, handleApi } from "./api";
import { BRAND_MARK_HASH, BRAND_MARK_SVG, FAVICON_HASH, FAVICON_SVG, GRAIN_HASH, GRAIN_SVG, SITE_JS, SITE_JS_HASH, THEME_BOOT_HASH, THEME_BOOT_JS } from "./assets";
import { SITE_CSS, SITE_CSS_HASH } from "./css";
import type { Env } from "./env";
import { iconGuidePage } from "./icon-guide";
import { handleCardPreview, handleMediaImage, handleOrgIcon } from "./media";
import { homePage, libraryAxisAnalysisPage, libraryPage, notFoundPage, robotsTxt, sitemapXml } from "./pages";

export type { Env } from "./env";

function asset(body: string, type: string, url: URL, expectedHash: string): Response {
  const versioned = url.searchParams.get("v") === expectedHash;
  const cacheControl = versioned ? "public, max-age=31536000, immutable" : "public, max-age=300, must-revalidate";
  return new Response(body, { headers: { "Content-Type": type, "Cache-Control": cacheControl, ETag: `"${expectedHash}"` } });
}

export default {
  async fetch(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    // One canonical host: www visits keep working but point at the apex.
    if (url.hostname.startsWith("www.")) {
      return Response.redirect(`${env.SITE_URL}${url.pathname}${url.search}`, 301);
    }
    if (url.pathname === API_BASE || url.pathname.startsWith(API_BASE + "/")) return handleApi(req, env, url);
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });

    const path = url.pathname;
    if (path === "/") return homePage(env, url);
    if (path === "/icons" || path === "/icons/") return iconGuidePage(env);
    if (path === "/robots.txt") return robotsTxt(env);
    if (path === "/sitemap.xml") return sitemapXml(env);
    if (path === "/assets/site.css") return asset(SITE_CSS, "text/css; charset=utf-8", url, SITE_CSS_HASH);
    if (path === "/assets/site.js") return asset(SITE_JS, "text/javascript; charset=utf-8", url, SITE_JS_HASH);
    if (path === "/assets/theme-boot.js") return asset(THEME_BOOT_JS, "text/javascript; charset=utf-8", url, THEME_BOOT_HASH);
    if (path === "/assets/brand-mark.svg") return asset(BRAND_MARK_SVG, "image/svg+xml", url, BRAND_MARK_HASH);
    if (path === "/assets/grain.svg") return asset(GRAIN_SVG, "image/svg+xml", url, GRAIN_HASH);
    if (path === "/favicon.svg" || path === "/favicon.ico") return asset(FAVICON_SVG, "image/svg+xml", url, FAVICON_HASH);
    const media = /^\/media\/img\/([0-9a-f]{24})$/.exec(path);
    if (media) return handleMediaImage(req, env, media[1], ctx);
    const orgIcon = /^\/media\/org-icon\/([^/]+)$/.exec(path);
    if (orgIcon) return handleOrgIcon(req, env, decodeURIComponent(orgIcon[1]), ctx);
    const preview = /^\/media\/preview\/([^/]+)$/.exec(path);
    if (preview) return handleCardPreview(req, env, decodeURIComponent(preview[1]), ctx);
    const analyticsRoot = /^\/libraries\/([^/]+)\/analytics\/?$/.exec(path);
    if (analyticsRoot) {
      return Response.redirect(`${env.SITE_URL}/libraries/${encodeURIComponent(decodeURIComponent(analyticsRoot[1]))}#analytics`, 302);
    }
    const analyticsAxis = /^\/libraries\/([^/]+)\/analytics\/([^/]+)\/?$/.exec(path);
    if (analyticsAxis) {
      return libraryAxisAnalysisPage(env, decodeURIComponent(analyticsAxis[1]), decodeURIComponent(analyticsAxis[2]), req, url);
    }
    const m = /^\/libraries\/([^/]+)\/?$/.exec(path);
    if (m) return libraryPage(env, decodeURIComponent(m[1]), req, url);
    return notFoundPage(env);
  },
} satisfies ExportedHandler<Env>;

import { API_BASE, handleApi } from "./api";
import { BRAND_MARK_SVG, FAVICON_SVG, SITE_JS, THEME_BOOT_JS } from "./assets";
import { SITE_CSS } from "./css";
import type { Env } from "./env";
import { iconGuidePage } from "./icon-guide";
import { handleMediaImage, handleOrgIcon } from "./media";
import { homePage, libraryPage, notFoundPage, robotsTxt, sitemapXml } from "./pages";

export type { Env } from "./env";

function asset(body: string, type: string): Response {
  return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600" } });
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
    if (path === "/assets/site.css") return asset(SITE_CSS, "text/css; charset=utf-8");
    if (path === "/assets/site.js") return asset(SITE_JS, "text/javascript; charset=utf-8");
    if (path === "/assets/theme-boot.js") return asset(THEME_BOOT_JS, "text/javascript; charset=utf-8");
    if (path === "/assets/brand-mark.svg") return asset(BRAND_MARK_SVG, "image/svg+xml");
    if (path === "/favicon.svg" || path === "/favicon.ico") return asset(FAVICON_SVG, "image/svg+xml");
    const media = /^\/media\/img\/([0-9a-f]{24})$/.exec(path);
    if (media) return handleMediaImage(req, env, media[1], ctx);
    const orgIcon = /^\/media\/org-icon\/([^/]+)$/.exec(path);
    if (orgIcon) return handleOrgIcon(req, env, decodeURIComponent(orgIcon[1]), ctx);
    const m = /^\/libraries\/([^/]+)\/?$/.exec(path);
    if (m) return libraryPage(env, decodeURIComponent(m[1]), req, url);
    return notFoundPage(env);
  },
} satisfies ExportedHandler<Env>;

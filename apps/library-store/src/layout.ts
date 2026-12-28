import { BRAND_MARK_SVG, FAVICON_HASH, SITE_JS_HASH, THEME_BOOT_HASH } from "./assets";
import { SITE_CSS_HASH } from "./css";
import type { Env } from "./env";
import { esc, ldJson } from "./html";

export interface PageMeta {
  title: string;
  description: string;
  path: string;
  /** ui-check page class */
  pageClass: "directory" | "document" | "marketing";
  jsonLd: unknown[];
  noindex?: boolean;
}

const SUN = '<svg class="icon icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>';
const MOON = '<svg class="icon icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';

export function layout(env: Env, meta: PageMeta, body: string): string {
  const canonical = `${env.SITE_URL}${meta.path}`;
  const nav = [
    ["Libraries", "/"],
    ["Icon guide", "/icons"],
    ["Catalog API", "/api/catalog/v1"],
    ["Docs", `${env.DOCS_URL}/`],
    ["Release broker", env.BROKER_URL],
  ];
  const navLinks = nav.map(([label, href]) => `<a href="${esc(href)}">${esc(label)}</a>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.title)}</title>
<meta name="description" content="${esc(meta.description)}">
<link rel="canonical" href="${esc(canonical)}">
${meta.noindex ? '<meta name="robots" content="noindex">' : ""}
<meta name="color-scheme" content="light dark">
<meta property="og:title" content="${esc(meta.title)}">
<meta property="og:description" content="${esc(meta.description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:site_name" content="PackageHub Library Store">
<link rel="icon" href="/favicon.svg?v=${FAVICON_HASH}" type="image/svg+xml">
<link rel="preload" as="font" type="font/woff2" href="/fonts/inter-latin-opsz-normal.woff2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="/fonts/dm-sans-latin-opsz-normal.woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v=${SITE_CSS_HASH}">
<script src="/assets/theme-boot.js?v=${THEME_BOOT_HASH}"></script>
${meta.jsonLd.map((d) => `<script type="application/ld+json">${ldJson(d)}</script>`).join("\n")}
</head>
<body data-ui-check-page="${meta.pageClass}" data-docs="${esc(env.DOCS_URL)}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="bar">
    <a class="brand" href="/"><span class="brand-mark" aria-hidden="true">${BRAND_MARK_SVG}</span><span class="brand-text">PackageHub <span class="brand-sub">Library Store</span></span></a>
    <nav class="nav-inline" aria-label="Main">${navLinks}</nav>
    <details class="menu">
      <summary aria-label="Menu">Menu</summary>
      <nav aria-label="Main (menu)">${navLinks}</nav>
    </details>
    <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Switch theme" title="Switch theme">${SUN}${MOON}</button>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="footer-cols">
    <div>
      <p class="footer-head">Library Store</p>
      <ul>
        <li><a href="/">All libraries</a></li>
        <li><a href="/?ecosystem=web">Web</a></li>
        <li><a href="/?ecosystem=flutter">Flutter</a></li>
        <li><a href="/?ecosystem=qt">Qt and QML</a></li>
        <li><a href="/?ecosystem=d">D</a></li>
      </ul>
    </div>
    <div>
      <p class="footer-head">Developers</p>
      <ul>
        <li><a href="/icons">Icon guide</a></li>
        <li><a href="${esc(env.DOCS_URL)}/catalog-api/">Catalog API</a></li>
        <li><a href="${esc(env.DOCS_URL)}/deep-links/">Deep links</a></li>
        <li><a href="${esc(env.BROKER_URL)}">Release broker</a></li>
      </ul>
    </div>
    <div>
      <p class="footer-head">DevCentr</p>
      <ul>
        <li><a href="${esc(env.LIBTOOLBOX_DOWNLOAD_URL)}">Get Library Toolbox</a></li>
        <li><a href="https://github.com/dev-centr/packagehub">PackageHub on GitHub</a></li>
        <li><a href="https://devcentr.org">devcentr.org</a></li>
      </ul>
    </div>
  </div>
  <p class="footer-note">Library facts are read from each library's registry and repository. Downloads come straight from those sources.</p>
</footer>
<script src="/assets/site.js?v=${SITE_JS_HASH}" defer></script>
</body>
</html>`;
}

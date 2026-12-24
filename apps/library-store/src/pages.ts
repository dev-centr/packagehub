import { allLibraries, getLibrary, getLibraryReadme, listCollections, listEcosystems, listTags, searchLibraries } from "./db";
import { ID_PATTERN } from "./deeplink";
import type { Env } from "./env";
import { esc, htmlResponse, qs } from "./html";
import { layout } from "./layout";
import type { Ecosystem, LibraryCard, LibraryDetails, ReadmeVariantContent, ReadmeVariantMeta } from "./model";
import { effectiveLocale, parseAcceptLanguage, renderReadmeHtml, resolveReadmeVariant } from "./readme-i18n";

const PAGE_SIZE = 48;

const ORG = { "@type": "Organization", name: "DevCentr", url: "https://devcentr.org" };

function ecoName(ecos: Ecosystem[], id: string): string {
  return ecos.find((e) => e.id === id)?.name ?? id;
}

function card(lib: LibraryCard, ecos: Ecosystem[]): string {
  const tags = lib.tags.slice(0, 4).map((t) => `<li><a href="/${qs({ tag: t })}">${esc(t)}</a></li>`).join("");
  return `<li class="card">
  <div class="card-top">
    <h3><a href="/libraries/${esc(lib.id)}">${esc(lib.name)}</a></h3>
    ${lib.featured ? '<span class="badge badge-accent">Featured</span>' : ""}
  </div>
  <p class="card-meta"><span>${esc(ecoName(ecos, lib.ecosystem))}</span>${lib.latestVersion ? `<span>v${esc(lib.latestVersion)}</span>` : ""}${lib.license ? `<span>${esc(lib.license)}</span>` : ""}</p>
  <p class="card-summary">${esc(lib.summary)}</p>
  ${tags ? `<ul class="tags" aria-label="Tags">${tags}</ul>` : ""}
</li>`;
}

export async function homePage(env: Env, url: URL): Promise<Response> {
  const q = url.searchParams.get("q")?.trim().slice(0, 100) || undefined;
  const ecosystem = url.searchParams.get("ecosystem")?.trim() || undefined;
  const collection = url.searchParams.get("collection")?.trim() || undefined;
  const tag = url.searchParams.get("tag")?.trim() || undefined;
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const [ecos, collections, tags, found] = await Promise.all([
    listEcosystems(env.DB),
    listCollections(env.DB, ecosystem),
    listTags(env.DB, ecosystem),
    searchLibraries(env.DB, { q, ecosystem, collection, tag, offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE }),
  ]);
  const filtered = Boolean(q || ecosystem || collection || tag);
  const link = (over: Record<string, string | undefined>) => `/${qs({ q, ecosystem, collection, tag, ...over })}`;
  const pill = (label: string, href: string, current: boolean, count?: number) =>
    `<li><a class="pill${current ? " is-current" : ""}" href="${esc(href)}"${current ? ' aria-current="true"' : ""}>${esc(label)}${count !== undefined ? ` <span class="count">${count}</span>` : ""}</a></li>`;

  const ecoPills = [
    pill("All", link({ ecosystem: undefined, collection: undefined, tag: undefined }), !ecosystem),
    ...ecos.filter((e) => e.libraries > 0).map((e) => pill(e.name, link({ ecosystem: e.id, collection: undefined, tag: undefined }), ecosystem === e.id, e.libraries)),
  ].join("");
  const colPills = collections
    .filter((c) => c.libraries > 0)
    .map((c) => pill(c.name, link({ collection: collection === c.id ? undefined : c.id }), collection === c.id, c.libraries))
    .join("");
  const tagPills = tags
    .slice(0, 24)
    .map((t) => pill(t.tag, link({ tag: tag === t.tag ? undefined : t.tag }), tag === t.tag, t.libraries))
    .join("");

  const active: string[] = [];
  if (q) active.push(`matching “${esc(q)}”`);
  if (ecosystem) active.push(`in ${esc(ecoName(ecos, ecosystem))}`);
  if (collection) active.push(`on the ${esc(collections.find((c) => c.id === collection)?.name ?? collection)} shelf`);
  if (tag) active.push(`tagged ${esc(tag)}`);
  const heading = `${found.total} ${found.total === 1 ? "library" : "libraries"}${active.length ? " " + active.join(", ") : ""}`;

  const pages = Math.ceil(found.total / PAGE_SIZE);
  const pager =
    pages > 1
      ? `<nav class="pager" aria-label="Pages">${page > 1 ? `<a href="${esc(link({ page: String(page - 1) }))}">Previous</a>` : ""}<span>Page ${page} of ${pages}</span>${page < pages ? `<a href="${esc(link({ page: String(page + 1) }))}">Next</a>` : ""}</nav>`
      : "";

  const ecoOptions = ['<option value="">All ecosystems</option>', ...ecos.map((e) => `<option value="${esc(e.id)}"${ecosystem === e.id ? " selected" : ""}>${esc(e.name)}</option>`)].join("");

  const body = `<section class="hero">
  <h1>Library Store</h1>
  <p class="lede">Component libraries from many ecosystems in one catalog. Open any of them in Library Toolbox to keep reading offline.</p>
  <form class="search" action="/" method="get" role="search" toolname="search_libraries" tooldescription="Search the PackageHub Library Store for component libraries by keyword and ecosystem.">
    <label class="sr-only" for="q">Search libraries</label>
    <input id="q" name="q" type="search" value="${esc(q ?? "")}" placeholder="Search libraries" autocomplete="off" toolparamdescription="Keywords such as a library name, framework or tag">
    <label class="sr-only" for="ecosystem">Ecosystem</label>
    <select id="ecosystem" name="ecosystem" toolparamdescription="Ecosystem id: web, flutter, qt or d">${ecoOptions}</select>
    ${tag ? `<input type="hidden" name="tag" value="${esc(tag)}">` : ""}
    ${collection ? `<input type="hidden" name="collection" value="${esc(collection)}">` : ""}
    <button type="submit" class="btn btn-primary">Search</button>
  </form>
</section>
<div class="browse">
  <aside class="filters" aria-label="Filters">
    <details class="filter-group" open>
      <summary>Ecosystem</summary>
      <ul class="pills">${ecoPills}</ul>
    </details>
    ${colPills ? `<details class="filter-group" open><summary>Shelves</summary><ul class="pills">${colPills}</ul></details>` : ""}
    ${tagPills ? `<details class="filter-group" open><summary>Tags</summary><ul class="pills">${tagPills}</ul></details>` : ""}
  </aside>
  <section class="results" aria-labelledby="results-heading">
    <div class="results-head">
      <h2 id="results-heading">${heading}</h2>
      ${filtered ? '<a class="clear" href="/">Clear filters</a>' : ""}
    </div>
    ${found.items.length ? `<ul class="cards" data-ui-check-card-group="libraries">${found.items.map((l) => card(l, ecos)).join("")}</ul>` : '<p class="empty">No libraries match. Try fewer words or another ecosystem.</p>'}
    ${pager}
  </section>
</div>`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "PackageHub Library Store",
      url: env.SITE_URL + "/",
      publisher: ORG,
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: env.SITE_URL + "/?q={search_term_string}" },
        "query-input": "required name=search_term_string",
      },
    },
    { "@context": "https://schema.org", ...ORG },
  ];
  return htmlResponse(
    layout(
      env,
      {
        title: filtered ? `${heading} | PackageHub Library Store` : "PackageHub Library Store: component libraries for every ecosystem",
        description: "Browse and download component libraries for the web, Flutter, Qt and D, and open them in Library Toolbox.",
        path: filtered ? `/${qs({ q, ecosystem, collection, tag })}` : "/",
        pageClass: "directory",
        jsonLd,
        noindex: Boolean(q || page > 1),
      },
      body,
    ),
  );
}

function installBlock(lib: LibraryDetails): string {
  if (!lib.install.length) return "";
  const items = lib.install
    .map(
      (s, i) => `<div class="snippet">
  <p class="snippet-label" id="snip-${i}">${esc(s.manager)}</p>
  <div class="snippet-body"><pre aria-labelledby="snip-${i}"><code>${esc(s.command)}</code></pre><button type="button" class="btn btn-small copy" data-copy="${esc(s.command)}">Copy</button></div>
</div>`,
    )
    .join("");
  return `<section aria-labelledby="install-h"><h2 id="install-h">Install</h2>${items}</section>`;
}

function versionsBlock(lib: LibraryDetails): string {
  if (!lib.versions.length) return "";
  const rows = lib.versions
    .map(
      (v) => `<tr><td>${esc(v.version)}</td><td>${v.publishedAt ? `<time datetime="${esc(v.publishedAt)}">${esc(v.publishedAt.slice(0, 10))}</time>` : "—"}</td><td>${v.download ? `<a href="${esc(v.download)}" rel="nofollow">Download</a>` : "—"}</td></tr>`,
    )
    .join("");
  return `<section aria-labelledby="versions-h"><h2 id="versions-h">Versions</h2>
<div class="table-wrap"><table><thead><tr><th scope="col">Version</th><th scope="col">Published</th><th scope="col">File</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

function langQueryParam(v: ReadmeVariantMeta): string {
  const eff = effectiveLocale(v);
  return eff || (v.isDefault ? "default" : v.path);
}

function readmeBlock(
  lib: LibraryDetails,
  readme: ReadmeVariantContent,
  requested: string | null,
  matchedRequested: boolean,
): string {
  const eff = effectiveLocale(readme);
  const langAttr = eff || "en";
  const dirAttr = readme.rtl ? ' dir="rtl"' : "";
  const isSelected = (v: ReadmeVariantMeta) => v.path === readme.path;

  let switcher = "";
  if (lib.readmes.length > 1) {
    const pills = lib.readmes
      .map((v) => {
        const param = langQueryParam(v);
        const vEff = effectiveLocale(v);
        const cur = isSelected(v);
        const href = `/libraries/${encodeURIComponent(lib.id)}?lang=${encodeURIComponent(param)}`;
        const hreflang = vEff ? ` hreflang="${esc(vEff)}"` : "";
        return `<li><a class="pill${cur ? " is-current" : ""}" href="${esc(href)}"${hreflang}${cur ? ' aria-current="true"' : ""}>${esc(v.displayName)}</a></li>`;
      })
      .join("");
    if (lib.readmes.length <= 6) {
      switcher = `<nav class="readme-langs" aria-label="README languages"><ul class="pills">${pills}</ul></nav>`;
    } else {
      const options = lib.readmes
        .map((v) => {
          const param = langQueryParam(v);
          const cur = isSelected(v);
          const href = `/libraries/${encodeURIComponent(lib.id)}?lang=${encodeURIComponent(param)}`;
          const vEff = effectiveLocale(v);
          const label = vEff ? `${v.displayName} (${vEff})` : v.displayName;
          return `<option value="${esc(href)}"${cur ? " selected" : ""}>${esc(label)}</option>`;
        })
        .join("");
      switcher = `<div class="readme-langs-compact">
        <label class="sr-only" for="readme-lang-select">README language</label>
        <select id="readme-lang-select" class="readme-lang-select">${options}</select>
        <details class="readme-lang-all"><summary>All languages (${lib.readmes.length})</summary><nav aria-label="README languages"><ul class="pills">${pills}</ul></nav></details>
      </div>`;
    }
  }

  const fallbackNote =
    requested && !matchedRequested
      ? `<p class="readme-fallback-note" role="status">No README is available for <code>${esc(requested)}</code>; showing <strong>${esc(readme.displayName)}</strong>.</p>`
      : "";
  const sourceLink = readme.sourceUrl
    ? ` &middot; <a href="${esc(readme.sourceUrl)}" rel="noopener noreferrer">Source</a>`
    : "";
  const facts = lib.facts as { defaultBranch?: string };
  const html = renderReadmeHtml(readme.content, readme.format, {
    repoUrl: lib.repo,
    readmePath: readme.path,
    defaultBranch: facts.defaultBranch || "main",
    stripLangBar: lib.readmes.length > 1,
  });

  return `<section class="readme-section" aria-labelledby="readme-h">
  <div class="readme-head">
    <div class="readme-title-row">
      <h2 id="readme-h">README</h2>
      <p class="readme-meta"><code>${esc(readme.path)}</code>${eff ? ` &middot; <span class="badge">${esc(eff)}</span>` : ""}${readme.rtl ? ' <span class="badge">RTL</span>' : ""}${sourceLink}</p>
    </div>
    ${switcher}
  </div>
  ${fallbackNote}
  <div class="readme-body" lang="${esc(langAttr)}"${dirAttr}>${html}</div>
</section>`;
}

export async function libraryPage(env: Env, id: string, req?: Request, url?: URL): Promise<Response> {
  if (!ID_PATTERN.test(id)) return notFoundPage(env);
  const [lib, ecos] = await Promise.all([getLibrary(env.DB, id, env.SITE_URL), listEcosystems(env.DB)]);
  if (!lib) return notFoundPage(env);
  const requestedLang = url?.searchParams.get("lang")?.trim().slice(0, 64) || null;
  let readmeSection = "";
  let varyAcceptLanguage = false;
  if (lib.readmes.length > 0) {
    const acceptLang = req?.headers.get("Accept-Language") ?? null;
    const prefs = [...(requestedLang ? [requestedLang] : []), ...parseAcceptLanguage(acceptLang)];
    const resolved = resolveReadmeVariant(lib.readmes, prefs);
    if (resolved) {
      const content = await getLibraryReadme(env.DB, lib.id, resolved.variant.path);
      if (content) {
        readmeSection = readmeBlock(lib, content, requestedLang, resolved.matchedRequested);
        if (!requestedLang && lib.readmes.length > 1) varyAcceptLanguage = true;
      }
    }
  }
  const eco = ecoName(ecos, lib.ecosystem);
  const facts = lib.facts as { sources?: string[]; fetchedAt?: string };
  const factRows: [string, string][] = [
    ["Ecosystem", `<a href="/${qs({ ecosystem: lib.ecosystem })}">${esc(eco)}</a>`],
    ["License", lib.license ? esc(lib.license) : "Not stated by the registry; see the repository"],
    ["Latest version", lib.latestVersion ? esc(lib.latestVersion) : "No tagged release"],
  ];
  if (lib.latestPublishedAt) factRows.push(["Published", `<time datetime="${esc(lib.latestPublishedAt)}">${esc(lib.latestPublishedAt.slice(0, 10))}</time>`]);
  for (const r of lib.registries) factRows.push([`Registry: ${esc(r.registry)}`, r.url ? `<a href="${esc(r.url)}">${esc(r.name)}</a>` : esc(r.name)]);
  if (lib.repo) factRows.push(["Repository", `<a href="${esc(lib.repo)}">${esc(lib.repo.replace(/^https:\/\//, ""))}</a>`]);
  if (lib.homepage && lib.homepage !== lib.repo) factRows.push(["Homepage", `<a href="${esc(lib.homepage)}">${esc(lib.homepage.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a>`]);
  if (lib.tags.length) factRows.push(["Tags", lib.tags.map((t) => `<a href="/${qs({ tag: t })}">${esc(t)}</a>`).join(", ")]);
  if (facts.fetchedAt) factRows.push(["Facts read", `${esc(String(facts.fetchedAt).slice(0, 10))} from ${esc((facts.sources ?? []).join(", "))}`]);

  const download = lib.download
    ? `<a class="btn" href="${esc(lib.download.url)}" rel="nofollow">${esc(lib.download.label)}</a>`
    : "";
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Library Store</a></li><li><a href="/${qs({ ecosystem: lib.ecosystem })}">${esc(eco)}</a></li><li aria-current="page">${esc(lib.name)}</li></ol></nav>
<article class="library" data-library-id="${esc(lib.id)}" data-ecosystem="${esc(lib.ecosystem)}">
  <header class="library-head">
    <h1>${esc(lib.name)}</h1>
    <p class="card-meta"><span>${esc(eco)}</span>${lib.latestVersion ? `<span>v${esc(lib.latestVersion)}</span>` : ""}${lib.license ? `<span>${esc(lib.license)}</span>` : ""}</p>
    <p class="lede">${esc(lib.summary)}</p>
    <div class="actions">
      <a class="btn btn-primary" id="open-in-app" href="${esc(lib.deepLinks.libtoolbox)}" data-deeplink="${esc(lib.deepLinks.libtoolbox)}">Open in Library Toolbox</a>
      ${download}
      ${lib.repo ? `<a class="btn" href="${esc(lib.repo)}">Repository</a>` : ""}
    </div>
    <p class="get-app">No Library Toolbox yet? <a href="${esc(env.LIBTOOLBOX_DOWNLOAD_URL)}">Get it for Windows</a>.</p>
    <div class="open-fallback" id="open-fallback" role="status" hidden>
      <p><strong>Library Toolbox did not open.</strong> It may not be installed on this computer.</p>
      <p><a class="btn btn-primary" href="${esc(env.LIBTOOLBOX_DOWNLOAD_URL)}">Download Library Toolbox</a> <a class="btn" href="${esc(lib.download?.url ?? lib.repo)}" rel="nofollow">Download the library instead</a></p>
    </div>
  </header>
  <div class="library-body">
    <div class="library-main">
      ${lib.description && lib.description !== lib.summary ? `<section aria-labelledby="about-h"><h2 id="about-h">About</h2><p>${esc(lib.description)}</p></section>` : ""}
      ${installBlock(lib)}
      ${readmeSection}
      ${versionsBlock(lib)}
    </div>
    <aside class="library-facts" aria-label="Facts">
      <dl>${factRows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    </aside>
  </div>
</article>`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareSourceCode",
      name: lib.name,
      description: lib.description || lib.summary,
      url: lib.packagehubUrl,
      codeRepository: lib.repo || undefined,
      license: lib.license || undefined,
      version: lib.latestVersion || undefined,
      programmingLanguage: ({ web: "JavaScript", flutter: "Dart", qt: "QML", d: "D" } as Record<string, string>)[lib.ecosystem],
      keywords: lib.tags.join(", "),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Library Store", item: env.SITE_URL + "/" },
        { "@type": "ListItem", position: 2, name: eco, item: `${env.SITE_URL}/?ecosystem=${lib.ecosystem}` },
        { "@type": "ListItem", position: 3, name: lib.name, item: lib.packagehubUrl },
      ],
    },
  ];
  return htmlResponse(
    layout(
      env,
      {
        title: `${lib.name} (${eco}) | PackageHub Library Store`,
        description: lib.summary || `${lib.name} on the PackageHub Library Store`,
        path: `/libraries/${lib.id}`,
        pageClass: "document",
        jsonLd,
      },
      body,
    ),
    200,
    300,
    varyAcceptLanguage ? { Vary: "Accept-Language" } : undefined,
  );
}

export function notFoundPage(env: Env): Response {
  return htmlResponse(
    layout(
      env,
      { title: "Not found | PackageHub Library Store", description: "This page does not exist.", path: "/404", pageClass: "document", jsonLd: [], noindex: true },
      '<section class="hero"><h1>Not found</h1><p class="lede">No library or page lives at this address.</p><p><a class="btn btn-primary" href="/">Browse the Library Store</a></p></section>',
    ),
    404,
    60,
  );
}

export function robotsTxt(env: Env): Response {
  return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${env.SITE_URL}/sitemap.xml\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

export async function sitemapXml(env: Env): Promise<Response> {
  const [libs, ecos] = await Promise.all([allLibraries(env.DB, env.SITE_URL), listEcosystems(env.DB)]);
  const urls = [
    `<url><loc>${esc(env.SITE_URL)}/</loc></url>`,
    ...ecos.filter((e) => e.libraries > 0).map((e) => `<url><loc>${esc(env.SITE_URL)}/?ecosystem=${esc(e.id)}</loc></url>`),
    ...libs.map((l) => `<url><loc>${esc(l.packagehubUrl)}</loc><lastmod>${esc(l.updatedAt.slice(0, 10))}</lastmod></url>`),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

import {
  allLibraries,
  getLibrary,
  getLibraryReadme,
  listCollections,
  listEcosystems,
  listIndexedImageHashes,
  listPublishers,
  listTags,
  normalizeScope,
  normalizeSort,
  searchLibraries,
  type SortMode,
} from "./db";
import { buildAxisBreakdown, isAxisKey } from "./analysis";
import { EMPTY_ICON_X_SVG } from "./assets";
import { ID_PATTERN } from "./deeplink";
import type { Env } from "./env";
import { getOrGenerateAxisExplanation } from "./gemini-analysis";
import { esc, htmlResponse, qs } from "./html";
import { layout } from "./layout";
import { readmeImageHash } from "./media";
import type { Ecosystem, LibraryCard, LibraryDetails, PublisherSummary, RatingScope, ReadmeVariantContent, ReadmeVariantMeta, Screenshot, ScreenshotMode } from "./model";
import {
  confidenceLabel,
  isVisualKind,
  ratingSummaryTitle,
  renderHostEnvelopeSvg,
  renderSegmentedRatingBarSvg,
  renderSpiderChartSvg,
  renderStarsSvg,
  tierLabel,
  weakestAxisFlag,
} from "./ratings";
import {
  detectForge,
  effectiveLocale,
  forgeDisplayName,
  parseAcceptLanguage,
  renderReadmeDocument,
  resolveReadmeVariant,
  type ForgeKind,
  type ReadmeHeading,
} from "./readme-i18n";

const PAGE_SIZE = 48;
const CARD_PREVIEW_SIZES = "(max-width: 607px) calc(100vw - 66px), (max-width: 860px) calc(50vw - 50px), (max-width: 1191px) calc(50vw - 182px), 256px";

const ORG = { "@type": "Organization", name: "DevCentr", url: "https://devcentr.org" };

const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: "featured", label: "Featured" },
  { id: "rating", label: "Top rated" },
  { id: "architecture", label: "Best architecture" },
  { id: "rising", label: "New & Rising" },
  { id: "solid", label: "Solid Picks" },
  { id: "recent", label: "Recently updated" },
];

function ecoName(ecos: Ecosystem[], id: string): string {
  return ecos.find((e) => e.id === id)?.name ?? id;
}

function forgeIconSvg(forge: ForgeKind): string {
  switch (forge) {
    case "github":
      return '<svg class="readme-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>';
    case "gitlab":
      return '<svg class="readme-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="m15.97 9.058-.895-2.756L13.3.842a.37.37 0 0 0-.702 0L10.82 6.302H5.18L3.402.842a.37.37 0 0 0-.702 0L.925 6.302.03 9.058a.744.744 0 0 0 .27.832L8 15.487l7.7-5.597a.744.744 0 0 0 .27-.832Z"/></svg>';
    case "codeberg":
      return '<svg class="readme-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M8 0a8 8 0 0 0-6.85 12.14L8 3.24l6.85 8.9A8 8 0 0 0 8 0Zm0 4.88 5.66 8.31A8 8 0 0 1 8 16a8 8 0 0 1-5.66-2.81L8 4.88Z"/></svg>';
    case "bitbucket":
      return '<svg class="readme-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M.96 1.5a.49.49 0 0 0-.48.57l2.06 12.5a.67.67 0 0 0 .66.56h9.86a.49.49 0 0 0 .48-.41l2.06-12.65a.49.49 0 0 0-.48-.57H.96Zm8.66 8.97H6.44L5.58 5.95h4.88l-.84 4.52Z"/></svg>';
    default:
      return '<svg class="readme-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M0 1.75A.75.75 0 0 1 .75 1h4.253c1.227 0 2.317.59 3 1.501A3.743 3.743 0 0 1 11.006 1h4.245a.75.75 0 0 1 .75.75v10.5a.75.75 0 0 1-.75.75h-4.507a2.25 2.25 0 0 0-1.591.659l-.622.621a.75.75 0 0 1-1.06 0l-.622-.621A2.25 2.25 0 0 0 5.258 13H.75a.75.75 0 0 1-.75-.75Zm7.251 10.324.004-5.073-.002-2.253A2.25 2.25 0 0 0 5.003 2.5H1.5v9h3.757a3.75 3.75 0 0 1 1.994.574ZM8.755 4.75l-.004 7.322a3.752 3.752 0 0 1 1.992-.572H14.5v-9h-3.495a2.25 2.25 0 0 0-2.25 2.25Z"/></svg>';
  }
}

function libraryIcon(icon: string, size: "card" | "detail"): string {
  const px = size === "detail" ? 56 : 40;
  const safe = icon && (icon.startsWith("/") || /^https?:\/\//i.test(icon));
  if (safe) {
    const lazy = size === "card" ? ' loading="lazy"' : "";
    return `<span class="lib-icon lib-icon-${size} lib-icon-img"><img src="${esc(icon)}" alt="" width="${px}" height="${px}"${lazy} decoding="async"></span>`;
  }
  return `<span class="lib-icon lib-icon-${size} lib-icon-empty" aria-hidden="true" title="No icon yet">${EMPTY_ICON_X_SVG}</span>`;
}

function orgBadge(pub: PublisherSummary | null): string {
  if (!pub || !pub.iconUrl) return "";
  const label = pub.identityVerified ? `Published by ${pub.name} (Identity verified)` : `Published by ${pub.name}`;
  return `<a class="org-badge${pub.identityVerified ? " is-verified" : ""}" href="/${qs({ publisher: pub.id })}" title="${esc(label)}" aria-label="${esc(label)}"><img src="${esc(pub.iconUrl)}" alt="" width="24" height="24" loading="lazy" decoding="async"></a>`;
}

function cardRatingRow(lib: LibraryCard, scope: RatingScope): string {
  if (!lib.rating) return "";
  const title = ratingSummaryTitle(lib.rating);
  const displayScore = scope === "local" ? lib.rating.intrinsic : lib.rating.overall;
  const tier = lib.rating.tier
    ? `<span class="tier-pill tier-${esc(lib.rating.tier)}">${esc(tierLabel(lib.rating.tier))}</span>`
    : "";
  let envPill = "";
  if (lib.rating.host && Math.abs(lib.rating.intrinsic - lib.rating.overall) >= 0.3) {
    const envText =
      scope === "local"
        ? `${lib.rating.overall.toFixed(1)} global`
        : `${lib.rating.intrinsic.toFixed(1)} in ${lib.rating.host.name}`;
    envPill = `<span class="card-env-pill" title="Intrinsic craft ${esc(lib.rating.intrinsic.toFixed(1))} in ${esc(lib.rating.host.name)} (${esc(lib.rating.host.overall.toFixed(1))} engine envelope)">${esc(envText)}</span>`;
  }
  const weak = weakestAxisFlag(lib.rating);
  const warnPill = weak
    ? `<span class="card-warn-pill" title="Weakest metric: ${esc(weak.label)} ${esc(weak.score.toFixed(1))}/5">${esc(weak.shortLabel)} ${esc(weak.score.toFixed(1))}</span>`
    : "";
  return `<div class="card-rating" title="${esc(title)}">
    ${renderStarsSvg(displayScore, `card-${lib.id}`, "sm")}
    <span class="rating-num">${esc(displayScore.toFixed(1))}</span>
    ${tier}
    ${warnPill}
    ${envPill}
  </div>`;
}

const PREVIEW_SUN_SVG = '<svg class="preview-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="2.9" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.5v1.7M8 12.8v1.7M1.5 8h1.7M12.8 8h1.7M3.4 3.4l1.2 1.2M11.4 11.4l1.2 1.2M3.4 12.6l1.2-1.2M11.4 4.6l1.2-1.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const PREVIEW_MOON_SVG = '<svg class="preview-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M13.2 9.8A5.4 5.4 0 0 1 6.2 2.8a5.4 5.4 0 1 0 7 7z" fill="currentColor"/></svg>';

function card(lib: LibraryCard, ecos: Ecosystem[], scope: RatingScope, previewMode?: ScreenshotMode): string {
  const tags = lib.tags
    .slice(0, 4)
    .map((t) =>
      t === "oss"
        ? `<li><a class="tag-oss" href="/${qs({ tag: t })}" title="Open-source software">OSS</a></li>`
        : `<li><a href="/${qs({ tag: t })}">${esc(t)}</a></li>`,
    )
    .join("");
  const metaParts = [
    `<span class="meta-item meta-eco">${esc(ecoName(ecos, lib.ecosystem))}</span>`,
    lib.latestVersion ? `<span class="meta-item meta-ver">v${esc(lib.latestVersion)}</span>` : "",
    lib.license
      ? `<span class="meta-item meta-license" title="${esc(lib.license)}"><span class="meta-license-text${lib.license.length > 10 ? " is-faded" : ""}">${esc(lib.license)}</span></span>`
      : "",
  ]
    .filter(Boolean)
    .join("");
  const showPreview = isVisualKind(lib.kind) && Boolean(lib.preview?.url);
  const isWide = Boolean(lib.preview && lib.preview.width / Math.max(1, lib.preview.height) > 1.85);
  const lightSrc = lib.preview?.url ?? "";
  const lightSrcset =
    showPreview && lib.preview?.variants && lib.preview.variants.length > 0
      ? lib.preview.variants.map((v) => `${v.url} ${v.width}w`).join(", ")
      : "";
  const lightAlt = lib.preview?.alt ?? `${lib.name} screenshot preview`;
  const darkPreview = showPreview ? lib.preview?.dark : undefined;
  const hasDark = Boolean(darkPreview?.url);
  const darkSrc = darkPreview?.url ?? "";
  const darkSrcset =
    darkPreview?.variants && darkPreview.variants.length > 0
      ? darkPreview.variants.map((v) => `${v.url} ${v.width}w`).join(", ")
      : "";
  const darkAlt = darkPreview?.alt ?? `${lib.name} dark screenshot preview`;
  const useDarkInitially = hasDark && previewMode === "dark";
  const initialSrc = useDarkInitially ? darkSrc : lightSrc;
  const initialSrcset = useDarkInitially ? darkSrcset : lightSrcset;
  const initialAlt = useDarkInitially ? darkAlt : lightAlt;
  const srcsetAttr = initialSrcset ? ` srcset="${esc(initialSrcset)}" sizes="${CARD_PREVIEW_SIZES}"` : "";
  const dualAttrs = hasDark
    ? ` data-preview-dual="true" data-light-src="${esc(lightSrc)}" data-light-srcset="${esc(lightSrcset)}" data-light-alt="${esc(lightAlt)}" data-dark-src="${esc(darkSrc)}" data-dark-srcset="${esc(darkSrcset)}" data-dark-alt="${esc(darkAlt)}"`
    : "";
  const bodyHtml =
    showPreview && lib.preview
      ? `<a class="card-preview${isWide ? " is-wide" : ""}" href="/libraries/${esc(lib.id)}" aria-label="${esc(lib.name)} screenshot preview"><img src="${esc(initialSrc)}"${srcsetAttr} alt="${esc(initialAlt)}" width="${lib.preview.width}" height="${lib.preview.height}" loading="lazy" decoding="async"${dualAttrs}></a>`
      : `<p class="card-summary">${esc(lib.summary)}</p>`;
  return `<li class="card${showPreview ? " card-visual" : ""}${lib.featured ? " card-featured" : ""}">
  <div class="card-head">
    ${libraryIcon(lib.icon, "card")}
    <div class="card-head-body">
      <div class="card-top">
        <h3><a href="/libraries/${esc(lib.id)}">${esc(lib.name)}</a></h3>
        ${orgBadge(lib.publisher)}
      </div>
      <p class="card-meta">${metaParts}</p>
    </div>
  </div>
  ${cardRatingRow(lib, scope)}
  ${bodyHtml}
  <div class="card-foot">
    <div class="card-tags-wrap">
      ${tags ? `<ul class="tags" aria-label="Tags">${tags}</ul>` : ""}
    </div>
    ${lib.featured ? '<span class="badge badge-accent">Featured</span>' : ""}
  </div>
</li>`;
}

export async function homePage(env: Env, url: URL): Promise<Response> {
  const q = url.searchParams.get("q")?.trim().slice(0, 100) || undefined;
  const ecosystem = url.searchParams.get("ecosystem")?.trim() || undefined;
  const collection = url.searchParams.get("collection")?.trim() || undefined;
  const tag = url.searchParams.get("tag")?.trim() || undefined;
  const publisher = url.searchParams.get("publisher")?.trim() || undefined;
  const sort = normalizeSort(url.searchParams.get("sort"));
  const scope = normalizeScope(url.searchParams.get("scope"));
  const rawPreview = url.searchParams.get("preview");
  const previewMode: ScreenshotMode | undefined = rawPreview === "dark" ? "dark" : rawPreview === "light" ? "light" : undefined;
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const [ecos, collections, tags, publishers, found] = await Promise.all([
    listEcosystems(env.DB),
    listCollections(env.DB, ecosystem),
    listTags(env.DB, ecosystem),
    listPublishers(env.DB),
    searchLibraries(env.DB, { q, ecosystem, collection, tag, publisher, sort, scope, offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE }),
  ]);
  const activePublisher = publisher ? publishers.find((p) => p.id === publisher) : undefined;
  const filtered = Boolean(q || ecosystem || collection || tag || publisher || sort !== "featured" || scope !== "global");
  const link = (over: Record<string, string | undefined>) =>
    `/${qs({
      q,
      ecosystem,
      collection,
      tag,
      publisher,
      sort: sort === "featured" ? undefined : sort,
      scope: scope === "global" ? undefined : scope,
      preview: previewMode,
      ...over,
    })}`;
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
  const sortPills = SORT_OPTIONS.map((opt) =>
    pill(opt.label, link({ sort: opt.id === "featured" ? undefined : opt.id, page: undefined }), sort === opt.id),
  ).join("");
  const scopePills =
    pill("Global", link({ scope: undefined, page: undefined }), scope === "global") +
    pill("In-context", link({ scope: "local", page: undefined }), scope === "local");

  const active: string[] = [];
  if (q) active.push(`matching “${esc(q)}”`);
  if (ecosystem) active.push(`in ${esc(ecoName(ecos, ecosystem))}`);
  if (collection) active.push(`on the ${esc(collections.find((c) => c.id === collection)?.name ?? collection)} shelf`);
  if (tag) active.push(`tagged ${esc(tag)}`);
  if (publisher) active.push(`published by ${esc(activePublisher?.name ?? publisher)}`);
  const heading = `${found.total} ${found.total === 1 ? "library" : "libraries"}${active.length ? " " + active.join(", ") : ""}`;

  const pages = Math.ceil(found.total / PAGE_SIZE);
  const pager =
    pages > 1
      ? `<nav class="pager" aria-label="Pages">${page > 1 ? `<a href="${esc(link({ page: String(page - 1) }))}">Previous</a>` : ""}<span>Page ${page} of ${pages}</span>${page < pages ? `<a href="${esc(link({ page: String(page + 1) }))}">Next</a>` : ""}</nav>`
      : "";

  const ecoOptions = ['<option value="">All ecosystems</option>', ...ecos.map((e) => `<option value="${esc(e.id)}"${ecosystem === e.id ? " selected" : ""}>${esc(e.name)}</option>`)].join("");

  const publisherBanner = activePublisher
    ? `<div class="publisher-banner">
        ${activePublisher.iconUrl ? `<img class="publisher-banner-icon" src="${esc(activePublisher.iconUrl)}" alt="" width="36" height="36" decoding="async">` : ""}
        <div>
          <p class="publisher-banner-title"><strong>${esc(activePublisher.name)}</strong>${activePublisher.identityVerified ? ' <span class="badge badge-verified">Identity verified</span>' : ""}</p>
          <p class="publisher-banner-sub">${activePublisher.url ? `<a href="${esc(activePublisher.url)}" rel="noopener noreferrer">${esc(activePublisher.url.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a> · ` : ""}<a href="/icons#org-icons">How publisher icons work</a></p>
        </div>
        <a class="clear" href="${esc(link({ publisher: undefined, page: undefined }))}">All publishers</a>
      </div>`
    : "";

  const previewSwitchHtml = (extraClass = "") =>
    found.items.length
      ? `<div class="preview-mode-switch${extraClass}" role="group" aria-label="Preview appearance" data-preview-switch data-explicit-preview="${previewMode ?? ""}">
          <button type="button" class="preview-mode-btn${previewMode !== "dark" ? " is-current" : ""}" data-preview-mode="light" aria-pressed="${previewMode !== "dark" ? "true" : "false"}" title="Show light screenshot previews">${PREVIEW_SUN_SVG}<span>Light</span></button>
          <button type="button" class="preview-mode-btn${previewMode === "dark" ? " is-current" : ""}" data-preview-mode="dark" aria-pressed="${previewMode === "dark" ? "true" : "false"}" title="Show dark screenshot previews where available">${PREVIEW_MOON_SVG}<span>Dark</span></button>
        </div>`
      : "";

  const body = `<section class="hero">
  <h1>Library Store</h1>
  <p class="lede">Component libraries and GUI engines from many ecosystems in one catalog. Open any of them in Library Toolbox to keep reading offline.</p>
</section>
<div class="search-dock-sentinel" data-search-dock-sentinel aria-hidden="true"></div>
<div class="search-dock" data-search-dock>
  <form class="search" action="/" method="get" role="search" toolname="search_libraries" tooldescription="Search the PackageHub Library Store for component libraries by keyword, ecosystem, publisher and sort order.">
    <label class="sr-only" for="q">Search libraries</label>
    <input id="q" name="q" type="search" value="${esc(q ?? "")}" placeholder="Search libraries" autocomplete="off" toolparamdescription="Keywords such as a library name, framework or tag">
    <label class="sr-only" for="ecosystem">Ecosystem</label>
    <span class="select-wrap">
      <select id="ecosystem" name="ecosystem" toolparamdescription="Ecosystem id: web, flutter, qt or d">${ecoOptions}</select>
      <svg class="select-caret" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </span>
    ${tag ? `<input type="hidden" name="tag" value="${esc(tag)}">` : ""}
    ${collection ? `<input type="hidden" name="collection" value="${esc(collection)}">` : ""}
    ${publisher ? `<input type="hidden" name="publisher" value="${esc(publisher)}">` : ""}
    ${sort !== "featured" ? `<input type="hidden" name="sort" value="${esc(sort)}">` : ""}
    ${scope !== "global" ? `<input type="hidden" name="scope" value="${esc(scope)}">` : ""}
    ${previewMode ? `<input type="hidden" name="preview" value="${esc(previewMode)}">` : ""}
    <button type="submit" class="btn btn-primary">Search</button>
    ${previewSwitchHtml(" search-dock-preview")}
  </form>
</div>
<div class="browse">
  <aside class="filters" aria-label="Filters">
    <details class="filter-group" open>
      <summary>Ecosystem</summary>
      <ul class="pills">${ecoPills}</ul>
    </details>
    ${colPills ? `<details class="filter-group" open><summary>Shelves</summary><ul class="pills">${colPills}</ul></details>` : ""}
    ${tagPills ? `<details class="filter-group" open><summary>Tags</summary><ul class="pills">${tagPills}</ul></details>` : ""}
    <p class="icon-nudge">Maintaining a library or org icon? <a href="/icons">See the icon guide</a> (supports <code>/.well-known/identity.json</code>).</p>
  </aside>
  <section class="results" aria-labelledby="results-heading">
    ${publisherBanner}
    <div class="results-head">
      <h2 id="results-heading">${heading}</h2>
      <div class="results-tools">
        <nav class="sort-bar" aria-label="Sort libraries"><ul class="pills">${sortPills}</ul></nav>
        <nav class="scope-switch" aria-label="Rating context"><ul class="pills">${scopePills}</ul></nav>
        ${previewSwitchHtml()}
        ${filtered ? '<a class="clear" href="/">Clear filters</a>' : ""}
      </div>
    </div>
    ${found.items.length ? `<ul class="cards" data-ui-check-card-group="libraries">${found.items.map((l) => card(l, ecos, scope, previewMode)).join("")}</ul>` : '<p class="empty">No libraries match. Try fewer words or another ecosystem.</p>'}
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
        description: "Browse and download component libraries and GUI engines for the web, Flutter, Qt and D, and open them in Library Toolbox.",
        path: filtered ? `/${qs({ q, ecosystem, collection, tag, publisher, sort: sort === "featured" ? undefined : sort })}` : "/",
        pageClass: "directory",
        jsonLd,
        noindex: Boolean(q || page > 1),
      },
      body,
    ),
  );
}

function ratingsPanel(lib: LibraryDetails): string {
  if (!lib.rating) return "";
  const r = lib.rating;
  const tier = r.tier
    ? `<span class="tier-pill tier-${esc(r.tier)}">${esc(tierLabel(r.tier))}</span>`
    : "";
  const hostNote = r.host
    ? `<p class="rating-env-note"><strong>${esc(r.intrinsic.toFixed(1))}</strong> intrinsic in ${
        r.host.inCatalog
          ? `<a href="/libraries/${esc(r.host.id)}">${esc(r.host.name)}</a>`
          : esc(r.host.name)
      } (<span>${esc(r.host.overall.toFixed(1))}</span> engine)</p>`
    : "";
  const axesHtml = r.axes
    .map(
      (a) => `<div class="rating-axis">
        <div class="rating-axis-head"><span>${esc(a.label)}${a.multiplier < 0.99 ? ` <span class="axis-mult">×${esc(a.multiplier.toFixed(2))}</span>` : ""}</span> <strong>${esc(a.score.toFixed(1))}</strong></div>
        <meter class="axis-meter" min="0" max="5" low="3" high="4.3" optimum="5" value="${esc(a.score.toFixed(1))}">${esc(a.score.toFixed(1))} out of 5</meter>
      </div>`,
    )
    .join("");
  return `<section class="rating-card" aria-labelledby="rating-h">
  <div class="rating-card-head">
    <h2 id="rating-h">Global Rating</h2>
    ${tier}
  </div>
  <div class="rating-card-score">
    ${renderStarsSvg(r.overall, `detail-${lib.id}`, "md")}
    <span class="rating-value"><span class="rating-big">${esc(r.overall.toFixed(1))}</span> <span class="rating-outof">/ 5</span></span>
  </div>
  ${hostNote}
  <p class="rating-area-note">Fitness area: <strong>${esc(String(r.areaPct))}%</strong>${r.rawAreaPct > r.areaPct ? ` <span class="rating-raw-area">(from ${esc(String(r.rawAreaPct))}% raw)</span>` : ""}</p>
  <div class="rating-axes">${axesHtml}</div>
  <p class="rating-jump"><a href="#analytics">Inspect architecture &amp; weights ↓</a></p>
</section>`;
}

function analyticsSection(lib: LibraryDetails): string {
  if (!lib.rating) return "";
  const r = lib.rating;
  const tier = r.tier
    ? `<span class="tier-pill tier-${esc(r.tier)}">${esc(tierLabel(r.tier))}</span>`
    : "";
  const confText = confidenceLabel(r.confidence);
  const confBadge = confText
    ? `<span class="badge">${esc(confText)}${r.reviewed ? ` · ${esc(r.reviewed)}` : ""}</span>`
    : "";
  const areaBadge = `<span class="badge badge-area">Fitness area ${esc(String(r.areaPct))}%</span>`;

  const legendItems = r.axes
    .map((a) => {
      const pct = Math.round(a.weight * 100);
      const delta =
        a.multiplier < 0.99
          ? `<span class="seg-delta">${esc(a.raw.toFixed(1))} → ${esc(a.score.toFixed(1))} (×${esc(a.multiplier.toFixed(2))})</span>`
          : `<span class="seg-delta is-clean">1.00×</span>`;
      return `<li class="seg-legend-item">
        <a class="seg-legend-btn" href="/libraries/${esc(lib.id)}/analytics/${esc(a.key)}" data-axis-key="${esc(a.key)}" data-full-label="${esc(a.label)} (${pct}%)">
          <span class="seg-legend-main">
            <span class="seg-swatch seg-swatch-${a.colorKey}" aria-hidden="true"></span>
            <span class="seg-legend-label">${esc(a.label)} <span class="seg-legend-w">${pct}%</span></span>
          </span>
          <span class="seg-legend-metrics">
            <span class="seg-legend-val">${esc(a.score.toFixed(1))}</span>
            ${delta}
            <span class="seg-legend-arrow" aria-hidden="true">→</span>
          </span>
        </a>
      </li>`;
    })
    .join("");

  const hasPenalty = r.axes.some((a) => a.multiplier < 0.99);
  const envBlock = r.host
    ? `<div class="envelope-card">
        <div class="envelope-head">
          <h3>Host Engine Envelope</h3>
          <span class="envelope-factor">×${esc(r.host.factor.toFixed(2))} envelope</span>
        </div>
        <p class="envelope-copy"><strong>${esc(r.intrinsic.toFixed(1))}★</strong> intrinsic craft running inside <strong>${
          r.host.inCatalog
            ? `<a href="/libraries/${esc(r.host.id)}">${esc(r.host.name)}</a>`
            : esc(r.host.name)
        }</strong> (${esc(r.host.overall.toFixed(1))}★ envelope) yields a <strong>${esc(r.overall.toFixed(1))}★</strong> global composite score.</p>
        ${renderHostEnvelopeSvg(r, lib.id)}
      </div>`
    : "";

  const capsHtml = r.capabilities.length
    ? `<div class="arch-block">
        <h3>Architectural Capabilities</h3>
        <ul class="cap-chips">${r.capabilities
          .map((c) => `<li class="cap-chip cap-${esc(c.status)}"><span class="cap-k">${esc(c.label)}</span> <span class="cap-v">${esc(c.display)}</span></li>`)
          .join("")}</ul>
      </div>`
    : "";

  const modsHtml = r.modifiers.length
    ? `<div class="arch-block">
        <h3>Weight Down-Scaling</h3>
        <ul class="modifiers-list">${r.modifiers
          .map(
            (m) => `<li><span class="mod-factor">×${esc(m.factor.toFixed(2))}</span> <span class="mod-axis">${esc(m.axis)}</span> — ${esc(m.reason)}</li>`,
          )
          .join("")}</ul>
      </div>`
    : `<div class="arch-block">
        <h3>Weight Down-Scaling</h3>
        <p class="mod-clean">Full weight (1.00×) — no architectural capability penalties applied.</p>
      </div>`;

  const caveatsHtml = r.caveats.length
    ? `<div class="arch-block">
        <h3>Caveats &amp; Watch-outs</h3>
        <ul class="caveats-list">${r.caveats.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
      </div>`
    : "";

  const relatedHtml = lib.related.length
    ? `<div class="arch-block">
        <h3>Related &amp; Alternatives</h3>
        <ul class="related-list">${lib.related
          .map(
            (rel) => `<li><span class="badge">${esc(rel.relation.replace(/-/g, " "))}</span> <a href="/libraries/${esc(rel.id)}">${esc(rel.id)}</a>${rel.note ? ` — ${esc(rel.note)}` : ""}</li>`,
          )
          .join("")}</ul>
      </div>`
    : "";

  return `<section id="analytics" class="analytics-deck" aria-labelledby="analytics-h">
  <div class="analytics-head">
    <div class="analytics-title-group">
      <h2 id="analytics-h">Architectural Analytics</h2>
      ${tier}
      ${areaBadge}
      ${confBadge}
    </div>
    <div class="analytics-score-summary">
      <span class="analytics-big">${esc(r.overall.toFixed(1))}</span><span class="analytics-outof"> / 5</span>
      <span class="analytics-scope-tag">${r.host ? "global composite" : "fitness score"}</span>
    </div>
  </div>
  <div class="seg-bar-wrap" data-seg-bar-wrap>
    <p class="seg-bar-caption">Weighted metric contribution — hover a segment for details or select any legend button for breakout criteria and AI scoring analysis.${hasPenalty ? " Muted bands show weight lost to architectural penalties." : ""}</p>
    ${renderSegmentedRatingBarSvg(r, lib.id, lib.id)}
    <ul class="seg-legend">${legendItems}</ul>
    <div class="seg-tooltip" role="tooltip" hidden></div>
  </div>
  ${envBlock}
  <div class="analytics-grid">
    <div class="radar-panel">
      <h3>Fitness Polygon</h3>
      ${renderSpiderChartSvg(r, lib.id)}
      <ul class="radar-legend">
        <li><span class="rl-swatch rl-eff" aria-hidden="true"></span>Effective (${esc(String(r.areaPct))}% area)</li>
        ${hasPenalty ? `<li><span class="rl-swatch rl-raw" aria-hidden="true"></span>Pre-penalty (${esc(String(r.rawAreaPct))}%)</li>` : ""}
        ${r.host ? `<li><span class="rl-swatch rl-host" aria-hidden="true"></span>Host envelope (${esc(r.host.overall.toFixed(1))})</li>` : ""}
      </ul>
      <p class="radar-note">Weighted polygon area equals overall intrinsic fitness (${esc(r.intrinsic.toFixed(1))}/5). Missing vectors, WebView, chrome, or token support pulls vertices inward.</p>
    </div>
    <div class="arch-details-panel">
      ${r.takeaway ? `<p class="arch-takeaway">${esc(r.takeaway)}</p>` : ""}
      ${capsHtml}
      ${modsHtml}
      ${caveatsHtml}
      ${relatedHtml}
    </div>
  </div>
</section>`;
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function sanitizeSwatches(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => String(c ?? "").trim())
    .filter((c) => HEX_COLOR_RE.test(c))
    .slice(0, 3);
}

function slugThemeId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function titleThemeName(id: string): string {
  return id
    .split(/[-_]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}

function themeDotSvg(swatches: string[], uid: string): string {
  const colors = swatches.length ? swatches : ["#6d93f2"];
  const clipId = `td-${uid.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (colors.length === 1) {
    return `<svg class="theme-dot-svg" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="${esc(colors[0])}"/><circle class="theme-dot-ring" cx="10" cy="10" r="8.5" fill="none"/></svg>`;
  }
  if (colors.length === 2) {
    return `<svg class="theme-dot-svg" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><defs><clipPath id="${esc(clipId)}"><circle cx="10" cy="10" r="9"/></clipPath></defs><g clip-path="url(#${esc(clipId)})"><path d="M0 0 H20 L0 20 Z" fill="${esc(colors[0])}"/><path d="M20 0 V20 H0 Z" fill="${esc(colors[1])}"/></g><circle class="theme-dot-ring" cx="10" cy="10" r="8.5" fill="none"/></svg>`;
  }
  return `<svg class="theme-dot-svg" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><defs><clipPath id="${esc(clipId)}"><circle cx="10" cy="10" r="9"/></clipPath></defs><g clip-path="url(#${esc(clipId)})"><path d="M10 10 L10 -1 A11 11 0 0 1 19.53 15.5 Z" fill="${esc(colors[0])}"/><path d="M10 10 L19.53 15.5 A11 11 0 0 1 0.47 15.5 Z" fill="${esc(colors[1])}"/><path d="M10 10 L0.47 15.5 A11 11 0 0 1 10 -1 Z" fill="${esc(colors[2])}"/></g><circle class="theme-dot-ring" cx="10" cy="10" r="8.5" fill="none"/></svg>`;
}

interface ThemeVariantOption {
  id: string;
  name: string;
  swatches: string[];
}

function screenshotThemeId(s: Screenshot): string {
  const raw = s.theme?.trim() || (s.themeName?.trim() ? slugThemeId(s.themeName.trim()) : "");
  return raw ? slugThemeId(raw) : "";
}

function screenshotsBlock(lib: LibraryDetails): string {
  if (!lib.screenshots.length) return "";
  const hasLight = lib.screenshots.some((s) => s.mode === "light");
  const hasDark = lib.screenshots.some((s) => s.mode === "dark");
  const hasModes = hasLight && hasDark;

  const themeMap = new Map<string, ThemeVariantOption>();
  for (const s of lib.screenshots) {
    const id = screenshotThemeId(s);
    if (!id) continue;
    const sw = sanitizeSwatches(s.swatches);
    const existing = themeMap.get(id);
    if (existing) {
      if (!existing.swatches.length && sw.length) existing.swatches = sw;
    } else {
      themeMap.set(id, {
        id,
        name: s.themeName?.trim() || titleThemeName(id),
        swatches: sw,
      });
    }
  }
  const themes = [...themeMap.values()];
  const hasThemes = themes.length >= 2;
  const hasControls = hasModes || hasThemes;
  const defaultMode: "" | ScreenshotMode = hasModes ? "light" : "";
  const defaultTheme = hasThemes ? themes[0].id : "";

  const isSingleAll = lib.screenshots.length === 1;
  let visibleInitial = 0;

  const items = lib.screenshots
    .map((s, i) => {
      const dims = `${s.width ? ` width="${esc(s.width)}"` : ""}${s.height ? ` height="${esc(s.height)}"` : ""}`;
      const alt = s.alt || s.label || `${lib.name} screenshot`;
      const modeVal = s.mode === "light" || s.mode === "dark" ? s.mode : "";
      const themeVal = screenshotThemeId(s);
      const matchesMode = !defaultMode || !modeVal || modeVal === defaultMode;
      const matchesTheme = !defaultTheme || !themeVal || themeVal === defaultTheme;
      const filteredOut = hasControls && !(matchesMode && matchesTheme);
      if (!filteredOut) visibleInitial++;
      const attrs = hasControls ? ` data-shot-mode="${esc(modeVal)}" data-shot-theme="${esc(themeVal)}"` : "";
      return `<figure class="shot-card${isSingleAll ? " shot-single" : ""}${filteredOut ? " is-filtered-out" : ""}"${attrs}>
  <a class="shot-link" href="${esc(s.url)}" data-lightbox-idx="${i}" data-shot-label="${esc(s.label)}" data-shot-alt="${esc(alt)}">
    <img src="${esc(s.url)}" alt="${esc(alt)}"${dims} loading="lazy" decoding="async">
  </a>
  <figcaption>${esc(s.label)}</figcaption>
</figure>`;
    })
    .join("");

  const galleryClass = (hasControls ? visibleInitial === 1 : isSingleAll) ? "shot-solo" : "shot-grid";
  const controlsHtml = hasControls
    ? `<div class="shot-controls" data-shot-controls data-default-mode="${esc(defaultMode)}" data-default-theme="${esc(defaultTheme)}">
      ${
        hasModes
          ? `<div class="shot-mode-switch" role="group" aria-label="Screenshot appearance">
        <button type="button" class="shot-mode-btn is-active" data-shot-mode="light" aria-pressed="true">${PREVIEW_SUN_SVG}<span>Light</span></button>
        <button type="button" class="shot-mode-btn" data-shot-mode="dark" aria-pressed="false">${PREVIEW_MOON_SVG}<span>Dark</span></button>
      </div>`
          : ""
      }
      ${
        hasThemes
          ? `<div class="shot-theme-picker" role="group" aria-label="Theme variants">
        <div class="shot-theme-dots" role="radiogroup" aria-label="Theme variant">
          ${themes
            .map((t, idx) => {
              const tone = t.swatches.length >= 3 ? "trio" : t.swatches.length === 2 ? "duo" : "mono";
              const active = t.id === defaultTheme;
              return `<button type="button" role="radio" class="theme-dot theme-dot-${tone}${active ? " is-active" : ""}" data-shot-theme="${esc(t.id)}" data-theme-name="${esc(t.name)}" aria-label="${esc(t.name)}" title="${esc(t.name)}" aria-checked="${active ? "true" : "false"}">${themeDotSvg(t.swatches, `${lib.id}-${idx}`)}</button>`;
            })
            .join("")}
        </div>
        <output class="shot-theme-name" data-shot-theme-name aria-live="polite">${esc(themes[0].name)}</output>
      </div>`
          : ""
      }
    </div>`
    : "";

  const lightbox = `<dialog id="shot-lightbox" class="shot-lightbox" aria-label="Screenshot viewer">
  <div class="shot-lightbox-bar">
    <span id="shot-lightbox-caption" class="shot-lightbox-caption"></span>
    <div class="shot-lightbox-actions">
      <button type="button" class="btn btn-small" id="shot-prev" aria-label="Previous screenshot"${isSingleAll ? " hidden" : ""}>Prev</button>
      <button type="button" class="btn btn-small" id="shot-next" aria-label="Next screenshot"${isSingleAll ? " hidden" : ""}>Next</button>
      <a class="btn btn-small" id="shot-open-raw" href="#" target="_blank" rel="noopener noreferrer">Open image</a>
      <button type="button" class="btn btn-small" id="shot-close" aria-label="Close">Close</button>
    </div>
  </div>
  <div class="shot-lightbox-stage"><img id="shot-lightbox-img" src="" alt=""></div>
</dialog>`;
  return `<section class="shots-section" aria-labelledby="shots-h">
  ${hasControls ? `<div class="shots-head"><h2 id="shots-h">Screenshots</h2>${controlsHtml}</div>` : '<h2 id="shots-h">Screenshots</h2>'}
  <div class="${galleryClass}"${hasControls ? " data-shot-gallery" : ""}>${items}</div>
  ${lightbox}
</section>`;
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

function outlineDropdown(headings: ReadmeHeading[]): string {
  if (headings.length < 2) return "";
  const items = headings
    .slice(0, 60)
    .map((h) => `<li class="outline-l${Math.min(h.level, 4)}"><a href="#${esc(h.id)}">${esc(h.text)}</a></li>`)
    .join("");
  return `<details class="readme-outline">
  <summary class="readme-ctrl" aria-label="README outline">Outline</summary>
  <nav class="readme-outline-menu" aria-label="README outline"><ul>${items}</ul></nav>
</details>`;
}

async function readmeBlock(
  env: Env,
  lib: LibraryDetails,
  readme: ReadmeVariantContent,
  requested: string | null,
  matchedRequested: boolean,
): Promise<string> {
  const eff = effectiveLocale(readme);
  const langAttr = eff || "en";
  const dirAttr = readme.rtl ? ' dir="rtl"' : "";
  const isSelected = (v: ReadmeVariantMeta) => v.path === readme.path;
  const forge = detectForge(lib.repo, readme.sourceUrl);
  const forgeName = forgeDisplayName(forge);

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

  const facts = lib.facts as { defaultBranch?: string };
  const baseOpts = {
    repoUrl: lib.repo,
    sourceUrl: readme.sourceUrl,
    readmePath: readme.path,
    defaultBranch: facts.defaultBranch || "main",
    stripLangBar: lib.readmes.length > 1,
  };

  let rendered = renderReadmeDocument(readme.content, readme.format, baseOpts);
  if (rendered.imageUrls.length > 0) {
    const urlToHash = new Map<string, string>();
    await Promise.all(
      rendered.imageUrls.map(async (u) => {
        urlToHash.set(u, await readmeImageHash(u));
      }),
    );
    const indexed = await listIndexedImageHashes(env.DB, [...urlToHash.values()]);
    if (indexed.size > 0) {
      rendered = renderReadmeDocument(readme.content, readme.format, {
        ...baseOpts,
        proxyImageUrl: (u) => {
          const h = urlToHash.get(u);
          return h && indexed.has(h) ? `/media/img/${h}` : null;
        },
      });
    }
  }

  const sourceBtn = readme.sourceUrl
    ? `<a class="readme-ctrl readme-source-btn" href="${esc(readme.sourceUrl)}" rel="noopener noreferrer">${forge === "generic" ? "Source" : `View on ${esc(forgeName)}`}</a>`
    : "";

  return `<section class="readme-frame readme-forge-${esc(forge)}" role="region" aria-labelledby="readme-h" data-forge="${esc(forge)}">
  <header class="readme-chrome">
    <div class="readme-chrome-left">
      <span class="readme-tab is-active">${forgeIconSvg(forge)}<h2 id="readme-h">README</h2></span>
      <span class="readme-file-meta"><code>${esc(readme.path)}</code>${eff ? `<span class="badge">${esc(eff)}</span>` : ""}${readme.rtl ? '<span class="badge">RTL</span>' : ""}</span>
    </div>
    <div class="readme-chrome-right">
      ${outlineDropdown(rendered.headings)}
      ${switcher}
      ${sourceBtn}
    </div>
  </header>
  ${fallbackNote}
  <div class="readme-body markdown-body" lang="${esc(langAttr)}"${dirAttr}>${rendered.html}</div>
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
        readmeSection = await readmeBlock(env, lib, content, requestedLang, resolved.matchedRequested);
        if (!requestedLang && lib.readmes.length > 1) varyAcceptLanguage = true;
      }
    }
  }
  const eco = ecoName(ecos, lib.ecosystem);
  const facts = lib.facts as { sources?: string[]; fetchedAt?: string };
  const factRows: [string, string][] = [
    ["Ecosystem", `<a href="/${qs({ ecosystem: lib.ecosystem })}">${esc(eco)}</a>`],
  ];
  if (lib.publisher) {
    const p = lib.publisher;
    const iconHtml = p.iconUrl
      ? `<img class="fact-org-icon" src="${esc(p.iconUrl)}" alt="" width="20" height="20" decoding="async">`
      : "";
    const verifyBadge = p.identityVerified
      ? ' <a class="badge badge-verified" href="/icons#org-icons" title="Icon verified via /.well-known/identity.json">Identity</a>'
      : "";
    factRows.push([
      "Publisher",
      `<span class="fact-publisher">${iconHtml ? `${iconHtml} ` : ""}<a href="/${qs({ publisher: p.id })}">${esc(p.name)}</a>${verifyBadge}</span>`,
    ]);
  }
  factRows.push(
    ["License", lib.license ? esc(lib.license) : "Not stated by the registry; see the repository"],
    ["Latest version", lib.latestVersion ? esc(lib.latestVersion) : "No tagged release"],
  );
  if (lib.latestPublishedAt) factRows.push(["Published", `<time datetime="${esc(lib.latestPublishedAt)}">${esc(lib.latestPublishedAt.slice(0, 10))}</time>`]);
  for (const r of lib.registries) factRows.push([`Registry: ${esc(r.registry)}`, r.url ? `<a href="${esc(r.url)}">${esc(r.name)}</a>` : esc(r.name)]);
  if (lib.repo) factRows.push(["Repository", `<a href="${esc(lib.repo)}">${esc(lib.repo.replace(/^https:\/\//, ""))}</a>`]);
  if (lib.homepage && lib.homepage !== lib.repo) factRows.push(["Homepage", `<a href="${esc(lib.homepage)}">${esc(lib.homepage.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a>`]);
  if (lib.demos.length) {
    factRows.push([
      lib.demos.length === 1 ? "Official demo" : "Official demos",
      lib.demos.map((d) => `<a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(d.label)}</a>`).join(", "),
    ]);
  }
  if (lib.examples.length) {
    factRows.push([
      "Examples",
      lib.examples.map((d) => `<a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(d.label)}</a>`).join(", "),
    ]);
  }
  if (lib.tags.length) factRows.push(["Tags", lib.tags.map((t) => `<a href="/${qs({ tag: t })}">${esc(t)}</a>`).join(", ")]);
  if (!lib.icon) factRows.push(["Icon", 'None yet — <a href="/icons">how to add or create one</a>']);
  if (facts.fetchedAt) factRows.push(["Facts read", `${esc(String(facts.fetchedAt).slice(0, 10))} from ${esc((facts.sources ?? []).join(", "))}`]);

  const demoBtn = lib.demos.length
    ? `<a class="btn btn-demo" href="${esc(lib.demos[0].url)}" target="_blank" rel="noopener noreferrer">${esc(lib.demos[0].label || "Official Demo")} <span aria-hidden="true">↗</span></a>`
    : "";
  const download = lib.download
    ? `<a class="btn" href="${esc(lib.download.url)}" rel="nofollow">${esc(lib.download.label)}</a>`
    : "";
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Library Store</a></li><li><a href="/${qs({ ecosystem: lib.ecosystem })}">${esc(eco)}</a></li><li aria-current="page">${esc(lib.name)}</li></ol></nav>
<article class="library" data-library-id="${esc(lib.id)}" data-ecosystem="${esc(lib.ecosystem)}">
  <header class="library-head">
    <div class="library-title-row">
      ${libraryIcon(lib.icon, "detail")}
      <div class="library-title-text">
        <h1>${esc(lib.name)}</h1>
        <p class="card-meta"><span>${esc(eco)}</span>${lib.latestVersion ? `<span>v${esc(lib.latestVersion)}</span>` : ""}${lib.license ? `<span>${esc(lib.license)}</span>` : ""}</p>
      </div>
    </div>
    <p class="lede">${esc(lib.summary)}</p>
    <div class="actions">
      <a class="btn btn-primary" id="open-in-app" href="${esc(lib.deepLinks.libtoolbox)}" data-deeplink="${esc(lib.deepLinks.libtoolbox)}">Open in Library Toolbox</a>
      ${demoBtn}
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
      ${analyticsSection(lib)}
      ${screenshotsBlock(lib)}
      ${installBlock(lib)}
      ${readmeSection}
      ${versionsBlock(lib)}
    </div>
    <aside class="library-facts" aria-label="Facts">
      ${ratingsPanel(lib)}
      <dl>${factRows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    </aside>
  </div>
</article>`;

  const absShots = lib.screenshots.map((s) => (s.url.startsWith("http") ? s.url : `${env.SITE_URL}${s.url}`));
  const absIcon = lib.icon ? (lib.icon.startsWith("http") ? lib.icon : `${env.SITE_URL}${lib.icon}`) : undefined;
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
      image: absIcon,
      screenshot: absShots.length ? absShots : undefined,
      sameAs: lib.demos.length ? lib.demos.map((d) => d.url) : undefined,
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

export async function libraryAxisAnalysisPage(
  env: Env,
  id: string,
  rawAxis: string,
  _req: Request,
  _url: URL,
): Promise<Response> {
  if (!ID_PATTERN.test(id) || !isAxisKey(rawAxis)) return notFoundPage(env);
  const [lib, ecos] = await Promise.all([getLibrary(env.DB, id, env.SITE_URL), listEcosystems(env.DB)]);
  if (!lib || !lib.rating) return notFoundPage(env);
  const breakdown = buildAxisBreakdown(lib, rawAxis);
  if (!breakdown) return notFoundPage(env);

  const explanation = await getOrGenerateAxisExplanation(env, lib, breakdown);
  const r = lib.rating;
  const eco = ecoName(ecos, lib.ecosystem);
  const axis = breakdown.axis;
  const tier = r.tier ? `<span class="tier-pill tier-${esc(r.tier)}">${esc(tierLabel(r.tier))}</span>` : "";
  const confText = confidenceLabel(r.confidence);
  const confBadge = confText
    ? `<span class="badge">${esc(confText)}${r.reviewed ? ` · ${esc(r.reviewed)}` : ""}</span>`
    : "";

  const noteByCriterion = new Map(explanation.criterionNotes.map((n) => [n.criterionId, n.note]));
  const isAi = explanation.source === "gemini" || explanation.source === "gemini-cached";
  const aiBadgeLabel = isAi
    ? `Gemini AI · ${explanation.model}${explanation.source === "gemini-cached" ? " (cached)" : ""}`
    : "Structured Analysis";
  const aiFootnote =
    explanation.source === "fallback" && explanation.unavailableReason === "unconfigured"
      ? `<p class="ai-footnote">Showing deterministic rubric analysis. Configure <code>GEMINI_API_KEY</code> on the Worker to enable live Gemini narrative explanations (cached in D1).</p>`
      : explanation.source === "fallback" && explanation.unavailableReason === "error"
        ? `<div class="ai-retry-row"><p class="ai-footnote">Gemini was temporarily unavailable, so deterministic rubric analysis is shown.</p><button type="button" class="btn btn-small" data-explain-retry>Retry Gemini explanation</button><span class="ai-retry-status" data-explain-status role="status"></span></div>`
        : `<p class="ai-footnote">Generated from PackageHub's catalog data and cached in D1 (${esc(explanation.generatedAt.slice(0, 10))}).</p>`;

  const tabsHtml = r.axes
    .map((a) => {
      const current = a.key === axis.key;
      return `<a class="axis-tab${current ? " is-current" : ""}" href="/libraries/${esc(lib.id)}/analytics/${esc(a.key)}"${current ? ' aria-current="page"' : ""}>
        <span class="seg-swatch seg-swatch-${a.colorKey}" aria-hidden="true"></span>
        <span class="axis-tab-lbl">${esc(a.label)}</span>
        <span class="axis-tab-val">${esc(a.score.toFixed(1))}</span>
      </a>`;
    })
    .join("");

  const hostBanner = r.host
    ? `<div class="envelope-card">
        <div class="envelope-head">
          <h3>Host Engine Envelope</h3>
          <span class="envelope-factor">×${esc(r.host.factor.toFixed(2))} envelope</span>
        </div>
        <p class="envelope-copy"><strong>${esc(r.intrinsic.toFixed(1))}★</strong> intrinsic craft running inside <strong>${
          r.host.inCatalog
            ? `<a href="/libraries/${esc(r.host.id)}">${esc(r.host.name)}</a>`
            : esc(r.host.name)
        }</strong> (${esc(r.host.overall.toFixed(1))}★ envelope) yields a <strong>${esc(r.overall.toFixed(1))}★</strong> global composite score.</p>
        ${renderHostEnvelopeSvg(r, `${lib.id}-${axis.key}`)}
      </div>`
    : "";

  const criteriaHtml = breakdown.criteria
    .map((c) => {
      const capsHtml = c.matchedCapabilities.length
        ? `<ul class="cap-chips">${c.matchedCapabilities
            .map((cap) => `<li class="cap-chip cap-${esc(cap.status)}"><span class="cap-k">${esc(cap.label)}</span> <span class="cap-v">${esc(cap.display)}</span></li>`)
            .join("")}${c.matchedModifiers
            .map((m) => `<li class="cap-chip cap-bad"><span class="cap-k">${esc(m.trait)} penalty</span> <span class="cap-v">×${esc(m.factor.toFixed(2))}</span></li>`)
            .join("")}</ul>`
        : "";
      const aiNote = noteByCriterion.get(c.id);
      return `<article class="criterion-card" id="criterion-${esc(c.id)}">
        <div class="criterion-head">
          <h3>${esc(c.title)}</h3>
          <span class="criterion-emphasis">${esc(c.emphasis)}</span>
        </div>
        <p class="criterion-measure">${esc(c.whatItMeasures)}</p>
        ${capsHtml}
        <dl class="criterion-meta">
          <div><dt>High bar (4.5–5.0)</dt><dd>${esc(c.highBar)}</dd></div>
          <div><dt>Penalty trigger</dt><dd>${esc(c.penaltySignal)}</dd></div>
        </dl>
        <p class="criterion-ai-note" data-criterion-note="${esc(c.id)}"${aiNote ? "" : " hidden"}>${aiNote ? esc(aiNote) : ""}</p>
      </article>`;
    })
    .join("");

  const modsHtml = breakdown.axisModifiers.length
    ? `<ul class="modifiers-list">${breakdown.axisModifiers
        .map(
          (m) => `<li><span class="mod-factor">×${esc(m.factor.toFixed(2))}</span> <span class="mod-axis">${esc(m.trait)}: ${esc(m.value)}</span> — ${esc(m.reason)}</li>`,
        )
        .join("")}</ul>`
    : `<p class="mod-clean">Full weight (1.00×) — no architectural penalty modifiers applied to ${esc(axis.label)}.</p>`;

  const bandsHtml = breakdown.rubric.scoringBands
    .map(
      (b) => `<tr class="band-row${b.id === breakdown.band.id ? " is-current" : ""}">
        <td><strong>${esc(b.range)}</strong></td>
        <td>${esc(b.label)}${b.id === breakdown.band.id ? ' <span class="badge badge-area">Current</span>' : ""}</td>
        <td>${esc(b.description)}</td>
      </tr>`,
    )
    .join("");

  const extraContext =
    r.caveats.length || lib.related.length
      ? `<div class="axis-extra-grid">
          ${r.caveats.length ? `<section class="axis-card"><h2>Caveats &amp; Watch-outs</h2><ul class="caveats-list">${r.caveats.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></section>` : ""}
          ${lib.related.length ? `<section class="axis-card"><h2>Related &amp; Alternatives</h2><ul class="related-list">${lib.related.map((rel) => `<li><span class="badge">${esc(rel.relation.replace(/-/g, " "))}</span> <a href="/libraries/${esc(rel.id)}">${esc(rel.id)}</a>${rel.note ? ` — ${esc(rel.note)}` : ""}</li>`).join("")}</ul></section>` : ""}
        </div>`
      : "";

  const body = `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Library Store</a></li><li><a href="/${qs({ ecosystem: lib.ecosystem })}">${esc(eco)}</a></li><li><a href="/libraries/${esc(lib.id)}">${esc(lib.name)}</a></li><li><a href="/libraries/${esc(lib.id)}#analytics">Architectural Analytics</a></li><li aria-current="page">${esc(axis.label)}</li></ol></nav>
<article class="axis-page" data-library-id="${esc(lib.id)}" data-axis-key="${esc(axis.key)}">
  <header class="axis-hero">
    <div class="axis-hero-top">
      <div class="library-title-row">
        ${libraryIcon(lib.icon, "detail")}
        <div class="library-title-text">
          <div class="analytics-title-group">
            <span class="seg-swatch seg-swatch-${axis.colorKey}" aria-hidden="true"></span>
            <h1>${esc(lib.name)} — ${esc(axis.label)} Analysis</h1>
          </div>
          <div class="analytics-title-group">
            ${tier}
            <span class="badge badge-area">${esc(breakdown.band.label)}</span>
            ${confBadge}
          </div>
        </div>
      </div>
      <div class="analytics-score-summary">
        <span class="analytics-big">${esc(axis.score.toFixed(1))}</span><span class="analytics-outof"> / 5</span>
        <span class="analytics-scope-tag">${breakdown.weightPct}% weight</span>
      </div>
    </div>
    <p class="lede">${esc(breakdown.rubric.summary)}</p>
    <div class="actions">
      <a class="btn" href="/libraries/${esc(lib.id)}#analytics">← Back to ${esc(lib.name)}</a>
      <a class="btn" href="/libraries/${esc(lib.id)}">Library overview</a>
    </div>
  </header>

  <nav class="axis-tabs" aria-label="Analytics axes">${tabsHtml}</nav>

  <section class="axis-card" aria-labelledby="math-h">
    <h2 id="math-h">Score Math &amp; Weighting</h2>
    <div class="axis-math-grid">
      <div class="axis-math-cell"><span class="axis-math-k">Raw score</span><span class="axis-math-v">${esc(axis.raw.toFixed(1))} / 5</span></div>
      <div class="axis-math-cell"><span class="axis-math-k">Modifier</span><span class="axis-math-v${axis.multiplier < 0.99 ? " is-penalized" : ""}">×${esc(axis.multiplier.toFixed(2))}</span></div>
      <div class="axis-math-cell"><span class="axis-math-k">Effective score</span><span class="axis-math-v">${esc(axis.score.toFixed(1))} / 5</span></div>
      <div class="axis-math-cell"><span class="axis-math-k">Axis weight</span><span class="axis-math-v">${breakdown.weightPct}%</span></div>
      <div class="axis-math-cell"><span class="axis-math-k">Contribution</span><span class="axis-math-v">+${esc(breakdown.weightedContribution.toFixed(2))} / ${esc(breakdown.maxContribution.toFixed(2))}</span></div>
    </div>
    ${hostBanner}
  </section>

  <section class="ai-explain-card" aria-labelledby="explain-h" data-explain-card data-explain-url="/api/catalog/v1/libraries/${esc(lib.id)}/analytics/${esc(axis.key)}">
    <div class="ai-explain-head">
      <h2 id="explain-h">Scoring Explanation</h2>
      <span class="ai-badge${isAi ? " is-ai" : ""}" data-explain-badge>${esc(aiBadgeLabel)}</span>
    </div>
    <p class="ai-summary" data-explain-summary>${esc(explanation.summary)}</p>
    <div class="ai-cols">
      <div>
        <h3>Strengths</h3>
        <ul class="ai-list" data-explain-strengths>${explanation.strengths.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      </div>
      <div>
        <h3>Gaps &amp; Trade-offs</h3>
        <ul class="ai-list" data-explain-gaps>${explanation.gaps.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>
      </div>
    </div>
    <p class="ai-rec"><strong>Recommendation:</strong> <span data-explain-rec>${esc(explanation.recommendation)}</span></p>
    ${aiFootnote}
  </section>

  <section class="axis-section" aria-labelledby="criteria-h">
    <h2 id="criteria-h">Breakout Criteria</h2>
    <p class="axis-section-lede">Sub-criteria evaluated when scoring <strong>${esc(axis.label)}</strong> for <code>${esc(r.kind || lib.kind)}</code> packages.</p>
    <div class="criteria-grid">${criteriaHtml}</div>
  </section>

  <section class="axis-card" aria-labelledby="mods-h">
    <h2 id="mods-h">Applied Weight Modifiers</h2>
    ${modsHtml}
  </section>

  <section class="axis-card" aria-labelledby="bands-h">
    <h2 id="bands-h">Score Band Reference</h2>
    <div class="band-table-wrap">
      <table class="band-table">
        <thead><tr><th>Range</th><th>Band</th><th>Interpretation</th></tr></thead>
        <tbody>${bandsHtml}</tbody>
      </table>
    </div>
  </section>

  ${extraContext}
</article>`;

  const pageUrl = `${env.SITE_URL}/libraries/${lib.id}/analytics/${axis.key}`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: `${lib.name} — ${axis.label} Analysis`,
      description: explanation.summary,
      url: pageUrl,
      about: { "@type": "SoftwareSourceCode", name: lib.name, url: lib.packagehubUrl },
      publisher: ORG,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Library Store", item: env.SITE_URL + "/" },
        { "@type": "ListItem", position: 2, name: eco, item: `${env.SITE_URL}/?ecosystem=${lib.ecosystem}` },
        { "@type": "ListItem", position: 3, name: lib.name, item: lib.packagehubUrl },
        { "@type": "ListItem", position: 4, name: "Architectural Analytics", item: `${lib.packagehubUrl}#analytics` },
        { "@type": "ListItem", position: 5, name: axis.label, item: pageUrl },
      ],
    },
  ];
  const maxAge = explanation.source === "fallback" && explanation.unavailableReason === "error" ? 30 : 300;
  return htmlResponse(
    layout(
      env,
      {
        title: `${lib.name} — ${axis.label} Analysis | PackageHub Library Store`,
        description: `${axis.label} breakout criteria and scoring explanation for ${lib.name} (${axis.score.toFixed(1)}/5, ${breakdown.weightPct}% weight).`,
        path: `/libraries/${lib.id}/analytics/${axis.key}`,
        pageClass: "document",
        jsonLd,
      },
      body,
    ),
    200,
    maxAge,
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
    `<url><loc>${esc(env.SITE_URL)}/icons</loc></url>`,
    ...ecos.filter((e) => e.libraries > 0).map((e) => `<url><loc>${esc(env.SITE_URL)}/?ecosystem=${esc(e.id)}</loc></url>`),
    ...libs.map((l) => `<url><loc>${esc(l.packagehubUrl)}</loc><lastmod>${esc(l.updatedAt.slice(0, 10))}</lastmod></url>`),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

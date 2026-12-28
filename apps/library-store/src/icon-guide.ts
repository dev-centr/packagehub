import { EMPTY_ICON_X_SVG } from "./assets";
import { listEcosystems, listIconCoverage, listPublishers } from "./db";
import type { Env } from "./env";
import { esc, htmlResponse } from "./html";
import { layout } from "./layout";
import type { Ecosystem, PublisherRecord } from "./model";

interface ResourceItem {
  name: string;
  url: string;
  tier: string;
  description: string;
  featured?: boolean;
}

const FREE_ICONS: ResourceItem[] = [
  {
    name: "Lucide",
    url: "https://lucide.dev",
    tier: "ISC",
    description: "Clean, consistent stroke-based SVG icon set maintained by the community. Easy to customize and export as a square mark.",
  },
  {
    name: "Tabler Icons",
    url: "https://tabler.io/icons",
    tier: "MIT",
    description: "Thousands of crisp vector icons on a 24×24 grid, with adjustable stroke width and color right in the browser.",
  },
  {
    name: "Phosphor Icons",
    url: "https://phosphoricons.com",
    tier: "MIT",
    description: "Flexible icon family with thin, regular, bold, fill, and duotone weights so a symbol can carry personality at small sizes.",
  },
  {
    name: "Heroicons",
    url: "https://heroicons.com",
    tier: "MIT",
    description: "Hand-crafted outline and solid SVG icons by the Tailwind CSS team, well balanced for 20px–40px UI surfaces.",
  },
  {
    name: "Iconify",
    url: "https://icon-sets.iconify.design",
    tier: "Open-source sets",
    description: "Unified browser and search index across more than a hundred open-source icon collections with direct SVG copy and download.",
  },
  {
    name: "Simple Icons",
    url: "https://simpleicons.org",
    tier: "CC0",
    description: "Over three thousand monochrome SVG brand marks for popular tools and frameworks (check each project’s trademark guidelines).",
  },
  {
    name: "SVGRepo",
    url: "https://www.svgrepo.com",
    tier: "Per-icon license",
    description: "Large searchable catalog of free SVG vectors and monochrome glyphs. Verify each icon’s individual license before bundling.",
  },
  {
    name: "Icon Kitchen",
    url: "https://icon.kitchen",
    tier: "Free tool",
    description: "Browser-based icon generator for pairing a foreground glyph, background color, and padding into ready-to-export app icons.",
  },
  {
    name: "Inkscape",
    url: "https://inkscape.org",
    tier: "GPL",
    description: "Full-featured open-source desktop vector editor for crafting original marks, simplifying AI traces, and saving clean SVGs.",
  },
  {
    name: "Penpot",
    url: "https://penpot.app",
    tier: "MPL-2.0",
    description: "Open-source browser-based design tool that uses SVG natively, convenient for collaborating on a library mark with contributors.",
  },
];

const FREE_AI_TOOLS: ResourceItem[] = [
  {
    name: "Recraft",
    url: "https://www.recraft.ai",
    tier: "Free daily credits",
    description: "Generates crisp vector marks and native SVG icons directly from text prompts without needing a manual raster trace step.",
  },
  {
    name: "Ideogram",
    url: "https://ideogram.ai",
    tier: "Free tier",
    description: "Strong at geometric emblems, badges, and clean flat-color marks with predictable framing inside a square canvas.",
  },
  {
    name: "Microsoft Designer",
    url: "https://designer.microsoft.com",
    tier: "Free account",
    description: "Free image generator with a Microsoft account, useful for exploring flat minimal icon concepts quickly.",
  },
  {
    name: "Google Gemini",
    url: "https://gemini.google.com",
    tier: "Free tier",
    description: "Supports prompt-based icon image concepts and can draft simple hand-editable geometric SVG code directly in chat.",
  },
  {
    name: "ChatGPT",
    url: "https://chatgpt.com",
    tier: "Free tier",
    description: "Useful for sketching icon concepts via image generation or iterating on compact inline SVG geometry for a repo icon.",
  },
  {
    name: "SVG.io",
    url: "https://svg.io",
    tier: "Free tier",
    description: "Focused text-to-SVG generator aimed specifically at producing simple, compact vector icons and symbols.",
  },
];

const PAID_SERVICES: ResourceItem[] = [
  {
    name: "Noun Project",
    url: "https://thenounproject.com",
    tier: "Paid license / sub",
    description: "Massive curated library of minimalist symbols and icons with royalty-free commercial licenses for teams and packages.",
  },
  {
    name: "Icons8",
    url: "https://icons8.com",
    tier: "Freemium / paid",
    description: "Cohesive multi-style icon packs (flat, color, outline, 3D) plus illustration tools with SVG downloads on paid plans.",
  },
  {
    name: "Flaticon",
    url: "https://www.flaticon.com",
    tier: "Freemium / paid",
    description: "Broad catalog of vector icon packs and stickers across many styles; paid plans remove attribution requirements.",
  },
  {
    name: "Streamline",
    url: "https://www.streamlinehq.com",
    tier: "Freemium / paid",
    description: "High-craft, consistent vector icon families built for design systems and developer tooling brands.",
  },
  {
    name: "Looka",
    url: "https://looka.com",
    tier: "Paid export",
    description: "Guided logo maker that builds palettes, symbol pairings, and clean square brand marks ready for repository assets.",
  },
  {
    name: "Canva Pro",
    url: "https://www.canva.com",
    tier: "Freemium / paid",
    description: "Approachable browser layout tool; Pro unlocks transparent PNG and SVG export for crisp square icons.",
  },
  {
    name: "Figma",
    url: "https://www.figma.com",
    tier: "Freemium / paid",
    description: "Industry-standard vector design canvas with SVG export, grid constraints, and community icon templates.",
  },
  {
    name: "Recraft Pro",
    url: "https://www.recraft.ai/pricing",
    tier: "Paid plan",
    description: "Unlocks private generations, full commercial ownership options, and higher monthly volume for native AI SVG output.",
  },
];

const META_RESOURCES: ResourceItem[] = [
  {
    name: "Nonprofit Resources",
    url: "https://nonprofit-resources.org",
    tier: "Directory",
    featured: true,
    description: "Curated directory of free and discounted software, design tools, and credits for nonprofits and open-source projects.",
  },
  {
    name: "Open Source Design",
    url: "https://opensourcedesign.net",
    tier: "Community",
    description: "Network of designers supporting open-source software, with a public job board for posting logo and icon requests.",
  },
  {
    name: "Free for Developers",
    url: "https://free-for.dev",
    tier: "Meta-list",
    description: "Community-maintained index of free tiers for SaaS, design, hosting, and developer tools useful to package maintainers.",
  },
  {
    name: "Open Collective",
    url: "https://opencollective.com",
    tier: "Funding",
    description: "Transparent funding platform where maintainers can collect sponsorships to commission custom icons or brand kits.",
  },
];

const TALENT_STORES: ResourceItem[] = [
  {
    name: "Fiverr",
    url: "https://www.fiverr.com/categories/graphics-design/creative-logo-design",
    tier: "Fixed-price gigs",
    featured: true,
    description: "Quick way to commission a fixed-price custom logo or SVG app icon from independent designers with clear deliverables.",
  },
  {
    name: "Upwork",
    url: "https://www.upwork.com",
    tier: "Freelancers",
    description: "Broad freelance marketplace for hiring a brand designer by fixed milestone or hourly rate, including larger icon sets.",
  },
  {
    name: "Contra",
    url: "https://contra.com",
    tier: "Independent",
    description: "Commission-free network of independent product and brand designers showcasing portfolio work directly.",
  },
  {
    name: "Dribbble Hire",
    url: "https://dribbble.com/hire",
    tier: "Portfolios",
    description: "Discover visual identity designers by icon style and message them directly for custom symbol commissions.",
  },
  {
    name: "99designs",
    url: "https://99designs.com",
    tier: "Contests / 1-to-1",
    description: "Option to run a logo contest or work one-to-one with a vetted designer when exploring multiple visual directions.",
  },
];

const AI_PROMPT = `Minimalist flat geometric app icon representing [your library concept], centered inside a 1:1 square frame with generous padding, bold simple silhouette legible at 32x32 pixels, two harmonious colors on a transparent or solid neutral background, clean vector-ready shapes, no text, no letters, no watermark, no drop shadows, no photorealism.`;

const KDL_SNIPPET = `library "your-library" display="Your Library" ecosystem="web" {
  npm "your-library"
  github "owner/your-library"
  icon "https://raw.githubusercontent.com/owner/your-library/main/icon.svg"
}`;

const IDENTITY_JSON_SNIPPET = `{
  "spec": "1",
  "name": "Your Org",
  "url": "https://your-org.example",
  "use": { "default": "mark" },
  "resources": [
    {
      "id": "mark",
      "role": "mark",
      "colorway": "full",
      "variants": [
        {
          "id": "mark",
          "tag": "1",
          "mediaType": "image/svg+xml",
          "url": "https://your-org.example/.well-known/identity/mark/1.svg",
          "sha256": "<lowercase 64-char sha256>",
          "default": true
        }
      ]
    }
  ]
}`;

const PUBLISHER_KDL_SNIPPET = `publisher "your-org" name="Your Org" url="https://your-org.example" {
  // Preferred: Identity manifest with SHA-256 verification
  identity "https://your-org.example/.well-known/identity.json" role="mark"
}

// Or point straight to an official GitHub repo file or org avatar:
publisher "your-org" name="Your Org" url="https://github.com/your-org" {
  icon "https://raw.githubusercontent.com/your-org/.github/main/profile/logo.svg"
  // Or: icon "https://github.com/your-org.png?size=128"
}`;

function publisherSourceLabel(p: PublisherRecord): string {
  if (p.iconSourceKind === "identity") return "Identity";
  if (p.iconSourceKind === "github-avatar") return "GitHub avatar";
  if (p.iconSourceKind === "url") return "Direct URL";
  return "Unset";
}

const EXAMPLE_MARK_SVG =
  '<svg class="example-mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><rect x="4" y="4" width="11" height="11" rx="3" fill="currentColor" opacity="0.9"/><rect x="17" y="4" width="11" height="11" rx="5.5" fill="currentColor" opacity="0.45"/><rect x="4" y="17" width="11" height="11" rx="5.5" fill="currentColor" opacity="0.45"/><rect x="17" y="17" width="11" height="11" rx="3" fill="currentColor" opacity="0.9"/></svg>';

function renderResourceCards(items: ResourceItem[]): string {
  return `<ul class="res-grid">${items
    .map(
      (item) => `<li class="res-card${item.featured ? " res-card-featured" : ""}">
  <div class="res-card-head">
    <h3><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.name)} <span aria-hidden="true">↗</span></a></h3>
    <span class="res-tier">${esc(item.tier)}</span>
  </div>
  <p>${esc(item.description)}</p>
</li>`,
    )
    .join("")}</ul>`;
}

function ecoName(ecos: Ecosystem[], id: string): string {
  return ecos.find((e) => e.id === id)?.name ?? id;
}

export async function iconGuidePage(env: Env): Promise<Response> {
  const [rows, ecos, publishers] = await Promise.all([listIconCoverage(env.DB), listEcosystems(env.DB), listPublishers(env.DB)]);
  const total = rows.length;
  const withIcon = rows.filter((r) => r.icon && (r.icon.startsWith("/") || /^https?:\/\//i.test(r.icon))).length;
  const missing = rows.filter((r) => !r.icon || !(r.icon.startsWith("/") || /^https?:\/\//i.test(r.icon)));

  const publisherListHtml = publishers.length
    ? `<ul class="publisher-grid">${publishers
        .map(
          (p) => `<li class="publisher-item${p.identityVerified ? " is-verified" : ""}">
        ${p.iconUrl ? `<img class="publisher-item-icon" src="${esc(p.iconUrl)}" alt="" width="32" height="32" loading="lazy" decoding="async">` : `<span class="lib-icon lib-icon-mini lib-icon-empty" aria-hidden="true">${EMPTY_ICON_X_SVG}</span>`}
        <div class="publisher-item-body">
          <a class="publisher-item-name" href="/?publisher=${encodeURIComponent(p.id)}">${esc(p.name)}</a>
          <span class="publisher-item-meta">${p.libraries} ${p.libraries === 1 ? "library" : "libraries"}</span>
        </div>
        <span class="badge${p.identityVerified ? " badge-verified" : ""}">${esc(publisherSourceLabel(p))}</span>
      </li>`,
        )
        .join("")}</ul>`
    : '<p class="empty">No publishers indexed yet.</p>';

  const missingSection = missing.length
    ? `<details class="missing-icons-list" open>
      <summary>${missing.length} ${missing.length === 1 ? "library" : "libraries"} currently showing the placeholder</summary>
      <ul class="missing-list">${missing
        .map(
          (lib) => `<li>
        <span class="lib-icon lib-icon-mini lib-icon-empty" aria-hidden="true">${EMPTY_ICON_X_SVG}</span>
        <a href="/libraries/${esc(lib.id)}">${esc(lib.name)}</a>
        <span class="missing-meta">${esc(ecoName(ecos, lib.ecosystem))}</span>
        ${lib.repo ? `<a class="missing-repo" href="${esc(lib.repo)}" rel="noopener noreferrer">Repo ↗</a>` : ""}
      </li>`,
        )
        .join("")}</ul>
    </details>`
    : `<p class="empty">Every library currently in the catalog has an icon. Check back as new libraries are added.</p>`;

  const jumpLinks = [
    ["Org icons & Identity", "#org-icons"],
    ["Free icons & editors", "#free-icons"],
    ["Free AI generators", "#free-ai"],
    ["Paid services", "#paid-services"],
    ["Meta-resources", "#meta-resources"],
    ["Hire a designer", "#talent-stores"],
    ["Add your icon", "#add-your-icon"],
    [`Missing icons (${missing.length})`, "#missing-icons"],
  ]
    .map(([label, href]) => `<li><a class="pill" href="${href}">${esc(label)}</a></li>`)
    .join("");

  const body = `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Library Store</a></li><li aria-current="page">Icon guide</li></ol></nav>
<article class="icon-guide">
  <header class="hero">
    <h1>Icons for your library</h1>
    <p class="lede">Every listing in the PackageHub Library Store has an icon slot. When a repository doesn’t have an icon yet, we show a quiet light-grey rounded-square X placeholder so developers can tell at a glance and add one when ready.</p>
    <p class="icon-coverage-line"><strong>${withIcon} of ${total}</strong> libraries in the catalog currently have an icon.${missing.length ? ` <a href="#missing-icons">See the ${missing.length} missing icons</a>.` : ""}</p>
  </header>

  <section class="icon-legend" aria-label="Icon slot comparison">
    <div class="icon-legend-item">
      <span class="lib-icon lib-icon-detail lib-icon-empty" aria-hidden="true">${EMPTY_ICON_X_SVG}</span>
      <div>
        <p class="icon-legend-title">No icon yet</p>
        <p class="icon-legend-desc">Quiet light-grey rounded-square X placeholder used when no dedicated square icon is detected for the repository.</p>
      </div>
    </div>
    <div class="icon-legend-item">
      <span class="lib-icon lib-icon-detail lib-icon-img">${EXAMPLE_MARK_SVG}</span>
      <div>
        <p class="icon-legend-title">With an icon</p>
        <p class="icon-legend-desc">Clean 1:1 square mark (SVG preferred, or transparent PNG) mirrored from the library repo or homepage.</p>
      </div>
    </div>
  </section>

  <nav class="icon-jump" aria-label="Sections">
    <ul class="pills">${jumpLinks}</ul>
  </nav>

  <section class="res-section" id="org-icons" aria-labelledby="org-icons-h">
    <h2 id="org-icons-h">Organization &amp; publisher icons (passive caching)</h2>
    <p class="res-intro">Organizations don’t upload icons to PackageHub. Instead, point your publisher record at an official HTTPS resource you already control—we fetch, validate, and edge-cache it passively at <code>/media/org-icon/&lt;publisher&gt;</code>.</p>
    <div class="icon-spec-grid">
      <div class="res-card res-card-featured">
        <div class="res-card-head">
          <h3>Preferred: Identity manifest</h3>
          <span class="badge badge-verified">Recommended</span>
        </div>
        <p>Serve a standard JSON catalog at <code>/.well-known/identity.json</code> on your domain (<a href="https://docs.devcentr.org/identity/" target="_blank" rel="noopener noreferrer">DevCentr Identity spec ↗</a> · <a href="https://github.com/dev-centr/identity" target="_blank" rel="noopener noreferrer">GitHub ↗</a>). PackageHub resolves the <code>mark</code> slot and verifies the variant’s lowercase hex <code>sha256</code> before caching.</p>
      </div>
      <div class="res-card">
        <div class="res-card-head">
          <h3>Fallback: Direct official URL</h3>
          <span class="res-tier">GitHub / HTTPS</span>
        </div>
        <p>If your org doesn’t publish <code>/.well-known/identity.json</code> yet, point to a raw file in your GitHub repo (such as <code>https://raw.githubusercontent.com/&lt;org&gt;/.github/main/profile/logo.svg</code>) or your GitHub org avatar (<code>https://github.com/&lt;org&gt;.png?size=128</code>).</p>
      </div>
    </div>
    <div class="snippet">
      <p class="snippet-label" id="identity-json-label">Minimal <code>/.well-known/identity.json</code> (serve over HTTPS with CORS <code>*</code>)</p>
      <div class="snippet-body"><pre aria-labelledby="identity-json-label"><code>${esc(IDENTITY_JSON_SNIPPET)}</code></pre><button type="button" class="btn btn-small copy" data-copy="${esc(IDENTITY_JSON_SNIPPET)}">Copy</button></div>
    </div>
    <div class="snippet">
      <p class="snippet-label" id="publisher-kdl-label">Register your publisher source in <code>apps/library-store/seed/libraries.kdl</code></p>
      <div class="snippet-body"><pre aria-labelledby="publisher-kdl-label"><code>${esc(PUBLISHER_KDL_SNIPPET)}</code></pre><button type="button" class="btn btn-small copy" data-copy="${esc(PUBLISHER_KDL_SNIPPET)}">Copy</button></div>
    </div>
    <details class="missing-icons-list" open>
      <summary>${publishers.length} ${publishers.length === 1 ? "publisher" : "publishers"} in the catalog</summary>
      ${publisherListHtml}
    </details>
  </section>

  <section class="res-section" id="free-icons" aria-labelledby="free-icons-h">
    <h2 id="free-icons-h">Free icon libraries &amp; SVG editors</h2>
    <p class="res-intro">Start here if you want a clean, permissively licensed symbol or a free vector editor to draw your own mark.</p>
    ${renderResourceCards(FREE_ICONS)}
  </section>

  <section class="res-section" id="free-ai" aria-labelledby="free-ai-h">
    <h2 id="free-ai-h">Free AI generative tools for icons</h2>
    <p class="res-intro">Generate initial mark ideas or vector drafts for free, then refine or trace them into a clean square SVG.</p>
    ${renderResourceCards(FREE_AI_TOOLS)}
    <div class="snippet">
      <p class="snippet-label" id="ai-prompt-label">Starter prompt (click Copy and fill in the brackets)</p>
      <div class="snippet-body"><pre aria-labelledby="ai-prompt-label"><code>${esc(AI_PROMPT)}</code></pre><button type="button" class="btn btn-small copy" data-copy="${esc(AI_PROMPT)}">Copy</button></div>
    </div>
    <p class="res-note">Tip: raster AI outputs often look fuzzy at 32×32 px. Trace them into a crisp 1:1 SVG (for example with Inkscape’s Trace Bitmap), simplify tiny details, and review the tool’s license and usage terms before publishing.</p>
  </section>

  <section class="res-section" id="paid-services" aria-labelledby="paid-services-h">
    <h2 id="paid-services-h">Paid icon packs, generators &amp; design services</h2>
    <p class="res-intro">Commercial libraries and design tools when you want deeper style variety, attribution-free licensing, or polished brand kits.</p>
    ${renderResourceCards(PAID_SERVICES)}
  </section>

  <section class="res-section" id="meta-resources" aria-labelledby="meta-resources-h">
    <h2 id="meta-resources-h">Meta-resources &amp; open-source / nonprofit perks</h2>
    <p class="res-intro">Directories and communities that help open-source maintainers and nonprofits access free or discounted design software and volunteer help.</p>
    ${renderResourceCards(META_RESOURCES)}
  </section>

  <section class="res-section" id="talent-stores" aria-labelledby="talent-stores-h">
    <h2 id="talent-stores-h">General talent stores &amp; freelance marketplaces</h2>
    <p class="res-intro">Commission a bespoke library icon when you’d rather hand the brief to an independent designer.</p>
    ${renderResourceCards(TALENT_STORES)}
    <div class="icon-checklist">
      <h3>Quick brief checklist</h3>
      <ul>
        <li>Ask for a 1:1 square SVG with a clean <code>viewBox</code> (plus a 512×512 transparent PNG backup).</li>
        <li>Check that the mark stays legible when scaled down to <code>32×32</code> pixels.</li>
        <li>Verify contrast on both light and dark backgrounds.</li>
        <li>Confirm full usage rights or a license compatible with your open-source repository.</li>
      </ul>
    </div>
  </section>

  <section class="res-section" id="add-your-icon" aria-labelledby="add-your-icon-h">
    <h2 id="add-your-icon-h">How to add your icon to PackageHub</h2>
    <div class="icon-spec-grid">
      <div class="res-card">
        <h3>Recommended formats</h3>
        <p>Square <code>1:1</code> SVG under 64 KiB (no embedded scripts or external links) is best. A transparent PNG between <code>256×256</code> and <code>512×512</code> works great too.</p>
      </div>
      <div class="res-card">
        <h3>Automatic discovery paths</h3>
        <p>Commit your mark to one of these repo paths and PackageHub can pick it up automatically: <code>icon.svg</code>, <code>icon.png</code>, <code>.github/icon.svg</code>, <code>.github/icon.png</code>, or a square <code>logo.svg</code> / <code>logo.png</code>. We also check <code>&lt;link rel="icon"&gt;</code> and <code>apple-touch-icon</code> on dedicated library homepages.</p>
      </div>
    </div>
    <div class="snippet">
      <p class="snippet-label" id="kdl-snippet-label">Or pin an explicit URL in <code>apps/library-store/seed/libraries.kdl</code></p>
      <div class="snippet-body"><pre aria-labelledby="kdl-snippet-label"><code>${esc(KDL_SNIPPET)}</code></pre><button type="button" class="btn btn-small copy" data-copy="${esc(KDL_SNIPPET)}">Copy</button></div>
    </div>
  </section>

  <section class="res-section" id="missing-icons" aria-labelledby="missing-icons-h">
    <h2 id="missing-icons-h">Libraries without an icon yet</h2>
    <p class="res-intro">These catalog entries currently display the light-grey X placeholder. Open a pull request adding an icon to any of their repositories or to <code>seed/libraries.kdl</code>.</p>
    ${missingSection}
  </section>
</article>`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Icons for your library",
      description: "Free icon libraries, free AI icon generators, paid services, nonprofit/open-source meta-resources, freelance talent stores, and repository setup instructions for PackageHub.",
      url: `${env.SITE_URL}/icons`,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Library Store", item: `${env.SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Icon guide", item: `${env.SITE_URL}/icons` },
      ],
    },
  ];

  return htmlResponse(
    layout(
      env,
      {
        title: "Icons for your library | PackageHub Library Store",
        description: "Free icon libraries, free AI icon generators, paid services, meta-resources like nonprofit-resources.org, and freelance stores like Fiverr to create a repository icon for PackageHub.",
        path: "/icons",
        pageClass: "document",
        jsonLd,
      },
      body,
    ),
  );
}

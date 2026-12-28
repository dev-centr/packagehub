import { env } from "cloudflare:workers";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/env";
import worker from "../src/index";
import { readmeImageHash } from "../src/media";

const E = env as unknown as Env;
const get = (path: string, init?: RequestInit) => worker.fetch(new Request(`https://packagehub.dev${path}`, init), E);

const lib = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: id,
  summary: `${id} summary`,
  ecosystem: "web",
  featured: 0,
  license: "MIT",
  repo: `https://github.com/example/${id}`,
  latest_version: "1.2.3",
  download_json: JSON.stringify({ url: `https://registry.npmjs.org/${id}/-/${id}-1.2.3.tgz`, kind: "registry-tarball", label: "Download 1.2.3 (.tgz)" }),
  registries_json: JSON.stringify([{ registry: "npm", name: id, url: `https://www.npmjs.com/package/${id}` }]),
  collections_json: JSON.stringify(["web-components"]),
  tags_json: JSON.stringify(["lit"]),
  install_json: JSON.stringify([{ manager: "npm", command: `npm install ${id}` }]),
  versions_json: JSON.stringify([
    { version: "1.2.3", download: `https://registry.npmjs.org/${id}/-/${id}-1.2.3.tgz` },
    { version: "1.2.2", download: `https://registry.npmjs.org/${id}/-/${id}-1.2.2.tgz` },
  ]),
  facts_json: JSON.stringify({ sources: ["npm", "GitHub"], fetchedAt: "2026-12-15T06:00:00.000Z" }),
  revision: "100",
  ...over,
});

let logoHash = "";

afterEach(() => {
  vi.restoreAllMocks();
});

beforeAll(async () => {
  const db = E.DB;
  logoHash = await readmeImageHash("https://raw.githubusercontent.com/Ray-lea/Argus/main/resources/logo.svg");
  await db.batch([
    db.prepare("INSERT INTO ecosystems (id, name, summary, sort) VALUES ('web','Web','Browser libraries',1), ('d','D','D GUI',2)"),
    db.prepare("INSERT INTO collections (id, ecosystem, name, summary, sort) VALUES ('web-components','web','Web components','',1), ('d-gui','d','D GUI toolkits','',1)"),
    db.prepare("INSERT INTO meta (key, value) VALUES ('revision', '200')"),
    db.prepare("INSERT INTO removed (id, revision) VALUES ('gone-lib', '150')"),
    db.prepare("INSERT INTO readme_images (hash, url, updated_at) VALUES (?1, ?2, '2026-12-28T00:00:00.000Z')").bind(
      logoHash,
      "https://raw.githubusercontent.com/Ray-lea/Argus/main/resources/logo.svg",
    ),
  ]);
  const argusReadmes = [
    {
      locale: "",
      declaredLocale: "zh-CN",
      isDefault: true,
      path: "README.md",
      format: "md",
      displayName: "简体中文 (Default)",
      rtl: false,
      sourceUrl: "https://github.com/Ray-lea/Argus/blob/main/README.md",
      content: "<!-- readme-locale: zh-CN -->\n# Argus\n<!-- languages:start -->\nbar\n<!-- languages:end -->\n默认中文说明\n",
    },
    {
      locale: "en",
      declaredLocale: "",
      isDefault: false,
      path: "readme/README.en.md",
      format: "md",
      displayName: "English",
      rtl: false,
      sourceUrl: "https://github.com/Ray-lea/Argus/blob/main/readme/README.en.md",
      content: "# Argus\n<!-- languages:start -->\nbar\n<!-- languages:end -->\n\n![Logo](../resources/logo.svg)\n\n## Install\n\nHello English.\n",
    },
    {
      locale: "ja",
      declaredLocale: "",
      isDefault: false,
      path: "readme/README.ja.md",
      format: "md",
      displayName: "日本語",
      rtl: false,
      sourceUrl: "https://github.com/Ray-lea/Argus/blob/main/readme/README.ja.md",
      content: "# Argus\n\nこんにちは世界。\n",
    },
    {
      locale: "pt-BR",
      declaredLocale: "",
      isDefault: false,
      path: "readme/README.pt-BR.md",
      format: "md",
      displayName: "Português (Brasil)",
      rtl: false,
      sourceUrl: "https://github.com/Ray-lea/Argus/blob/main/readme/README.pt-BR.md",
      content: "# Argus\n\nOlá Brasil.\n",
    },
    {
      locale: "ar",
      declaredLocale: "",
      isDefault: false,
      path: "readme/README.ar.md",
      format: "md",
      displayName: "العربية",
      rtl: true,
      sourceUrl: "https://github.com/Ray-lea/Argus/blob/main/readme/README.ar.md",
      content: "# أرغوس\n\nمرحبا <script>alert(1)</script>\n",
    },
  ];
  const rows = [
    lib("shoelace", {
      name: "Shoelace",
      summary: "A forward-thinking library of web components",
      icon: "/library-icons/shoelace.svg",
      demos_json: JSON.stringify([{ label: "Official Demo", url: "https://shoelace.style/" }]),
      examples_json: JSON.stringify([{ label: "Guide", url: "https://shoelace.style/getting-started/overview" }]),
      screenshots_json: JSON.stringify([
        { label: "Shoelace official demo", url: "/screenshots/shoelace/showcase.png", width: 1280, height: 800, alt: "Shoelace demo preview" },
      ]),
    }),
    lib("material-web", { tags_json: JSON.stringify(["lit", "material"]) }),
    lib("dew", {
      ecosystem: "d",
      featured: 1,
      license: "BSL-1.0",
      collections_json: JSON.stringify(["d-gui"]),
      tags_json: JSON.stringify(["dlang"]),
      revision: "200",
      summary: "Modern retained-mode GUI for D <b>bold</b>",
    }),
    lib("argus-demo", {
      name: "Argus Demo",
      repo: "https://github.com/Ray-lea/Argus",
      readmes_json: JSON.stringify(argusReadmes.map(({ content, ...meta }) => meta)),
      facts_json: JSON.stringify({ sources: ["GitHub"], fetchedAt: "2026-12-24T00:00:00.000Z", defaultBranch: "main" }),
    }),
  ];
  for (const r of rows) {
    const search = [r.id, r.name, r.summary, r.ecosystem, r.tags_json].join(" ").toLowerCase();
    const cols = Object.keys(r);
    await db
      .prepare(`INSERT INTO libraries (${cols.join(", ")}, search_text, updated_at) VALUES (${cols.map(() => "?").join(", ")}, ?, ?)`)
      .bind(...cols.map((c) => (r as Record<string, unknown>)[c]), search, "2026-12-15T06:00:00.000Z")
      .run();
  }
  for (const rm of argusReadmes) {
    await db
      .prepare(
        `INSERT INTO library_readmes (library_id, locale, declared_locale, is_default, path, format, display_name, rtl, content, source_url, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind("argus-demo", rm.locale, rm.declaredLocale, rm.isDefault ? 1 : 0, rm.path, rm.format, rm.displayName, rm.rtl ? 1 : 0, rm.content, rm.sourceUrl, "2026-12-24T00:00:00.000Z")
      .run();
  }
});

describe("catalog API", () => {
  it("lists ecosystems with library counts", async () => {
    const res = await get("/api/catalog/v1/ecosystems");
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const body = (await res.json()) as { id: string; libraries: number }[];
    expect(body).toEqual([expect.objectContaining({ id: "web", libraries: 3 }), expect.objectContaining({ id: "d", libraries: 1 })]);
  });

  it("filters libraries by ecosystem, tag, collection and query, featured first", async () => {
    const all = (await (await get("/api/catalog/v1/libraries")).json()) as { items: { id: string }[]; total: number };
    expect(all.total).toBe(4);
    expect(all.items[0].id).toBe("dew");
    const byTag = (await (await get("/api/catalog/v1/libraries?tag=material")).json()) as { items: { id: string }[] };
    expect(byTag.items.map((i) => i.id)).toEqual(["material-web"]);
    const byEco = (await (await get("/api/catalog/v1/libraries?ecosystem=d")).json()) as { items: { id: string }[] };
    expect(byEco.items.map((i) => i.id)).toEqual(["dew"]);
    const byCol = (await (await get("/api/catalog/v1/libraries?collection=web-components")).json()) as { total: number };
    expect(byCol.total).toBe(3);
    const byQ = (await (await get("/api/catalog/v1/libraries?q=forward%20thinking")).json()) as { items: { id: string }[] };
    expect(byQ.items.map((i) => i.id)).toEqual(["shoelace"]);
  });

  it("paginates with an opaque cursor", async () => {
    const first = (await (await get("/api/catalog/v1/libraries?limit=2")).json()) as { items: unknown[]; nextCursor: string };
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();
    const second = (await (await get(`/api/catalog/v1/libraries?limit=2&cursor=${encodeURIComponent(first.nextCursor)}`)).json()) as {
      items: unknown[];
      nextCursor: string | null;
    };
    expect(second.items).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
  });

  it("returns details with deep links, install snippets and versions", async () => {
    const d = (await (await get("/api/catalog/v1/libraries/dew")).json()) as Record<string, any>;
    expect(d.deepLinks).toEqual({ libtoolbox: "libtoolbox://library/d/dew", packagehub: "packagehub://library/d/dew" });
    expect(d.packagehubUrl).toBe("https://packagehub.dev/libraries/dew");
    expect(d.versions).toHaveLength(2);
    expect(d.install[0].manager).toBe("npm");
    expect(d.kind).toBe("component");
  });

  it("answers 304 to a matching If-None-Match", async () => {
    const first = await get("/api/catalog/v1/libraries/shoelace");
    const etag = first.headers.get("ETag")!;
    expect(etag).toMatch(/^".+"$/);
    const again = await get("/api/catalog/v1/libraries/shoelace", { headers: { "If-None-Match": etag } });
    expect(again.status).toBe(304);
    const weak = await get("/api/catalog/v1/libraries/shoelace", { headers: { "If-None-Match": `W/${etag}` } });
    expect(weak.status).toBe(304);
  });

  it("uses one error shape for unknown libraries and endpoints", async () => {
    const res = await get("/api/catalog/v1/libraries/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not-found", message: 'No library with id "nope".' } });
    expect((await get("/api/catalog/v1/whatever")).status).toBe(404);
    expect((await get("/api/catalog/v1/libraries/dew/demo")).status).toBe(404);
    expect((await get("/api/catalog/v1/libraries", { method: "POST" })).status).toBe(405);
  });

  it("redirects downloads to the upstream file", async () => {
    const latest = await get("/api/catalog/v1/libraries/shoelace/download");
    expect(latest.status).toBe(302);
    expect(latest.headers.get("Location")).toBe("https://registry.npmjs.org/shoelace/-/shoelace-1.2.3.tgz");
    const older = await get("/api/catalog/v1/libraries/shoelace/download?version=1.2.2");
    expect(older.headers.get("Location")).toBe("https://registry.npmjs.org/shoelace/-/shoelace-1.2.2.tgz");
    expect((await get("/api/catalog/v1/libraries/shoelace/download?version=9.9.9")).status).toBe(404);
  });

  it("reports changes and removals since a revision, and serves a snapshot", async () => {
    const ch = (await (await get("/api/catalog/v1/changes?since=120")).json()) as Record<string, unknown>;
    expect(ch).toMatchObject({ changed: ["dew"], removed: ["gone-lib"], revision: "200" });
    expect((await get("/api/catalog/v1/changes?since=abc")).status).toBe(400);
    const snap = (await (await get("/api/catalog/v1/snapshot")).json()) as { libraries: unknown[]; ecosystems: unknown[] };
    expect(snap.libraries).toHaveLength(4);
    expect(snap.ecosystems).toHaveLength(2);
  });

  it("serves localized README metadata and negotiated content via /libraries/{id}/readme", async () => {
    const details = (await (await get("/api/catalog/v1/libraries/argus-demo")).json()) as Record<string, any>;
    expect(details.readmes).toHaveLength(5);
    expect(details.readmes[0]).not.toHaveProperty("content");

    const jaRes = await get("/api/catalog/v1/libraries/argus-demo/readme", {
      headers: { "Accept-Language": "ja-JP,en;q=0.8" },
    });
    expect(jaRes.status).toBe(200);
    expect(jaRes.headers.get("Vary")).toBe("Accept-Language");
    const ja = (await jaRes.json()) as Record<string, any>;
    expect(ja.resolved.path).toBe("readme/README.ja.md");
    expect(ja.content).toContain("こんにちは世界。");

    const ptRes = await get("/api/catalog/v1/libraries/argus-demo/readme?lang=pt-BR");
    const pt = (await ptRes.json()) as Record<string, any>;
    expect(pt.resolved.locale).toBe("pt-BR");
    expect(pt.matchedRequested).toBe(true);

    const defRes = await get("/api/catalog/v1/libraries/argus-demo/readme?lang=default");
    const def = (await defRes.json()) as Record<string, any>;
    expect(def.resolved.isDefault).toBe(true);

    expect((await get("/api/catalog/v1/libraries/shoelace/readme")).status).toBe(404);
    expect((await get("/api/catalog/v1/libraries/nope/readme")).status).toBe(404);
  });
});

describe("README image proxy (/media/img/:hash)", () => {
  it("rejects malformed or unindexed hashes (SSRF guard)", async () => {
    expect((await get("/media/img/not-a-hash")).status).toBe(404);
    expect((await get("/media/img/000000000000000000000000")).status).toBe(404);
  });

  it("proxies indexed SVG images with sandbox CSP and caching headers", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response('<svg xmlns="http://www.w3.org/2000/svg"></svg>', {
        status: 200,
        headers: { "Content-Type": "image/svg+xml" },
      }),
    );
    const res = await get(`/media/img/${logoHash}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(res.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Cache-Control")).toContain("max-age=86400");
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("Library Store pages", () => {
  it("renders the catalog as server HTML with the theme toggle and a WebMCP form", async () => {
    const res = await get("/");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('data-ui-check-page="directory"');
    expect(html).toContain('href="/libraries/shoelace"');
    expect(html).toContain('toolname="search_libraries"');
    expect(html).toContain('id="theme-toggle"');
    expect(html).toContain('"@type":"WebSite"');
    expect(html).toContain('class="lib-icon lib-icon-card lib-icon-img"');
    expect(html).toContain('src="/library-icons/shoelace.svg"');
    expect(html).toContain('class="lib-icon lib-icon-card lib-icon-empty"');
    expect(html).toContain('href="/icons"');
    expect(html).not.toMatch(/\sstyle="/i);
  });

  it("filters the HTML catalog with query parameters", async () => {
    const html = await (await get("/?ecosystem=d")).text();
    expect(html).toContain('href="/libraries/dew"');
    expect(html).not.toContain('href="/libraries/shoelace"');
  });

  it("renders a library page with official demo link, screenshots gallery, lightbox, deep link, and JSON-LD", async () => {
    const html = await (await get("/libraries/shoelace")).text();
    expect(html).toContain('class="btn btn-demo"');
    expect(html).toContain('href="https://shoelace.style/"');
    expect(html).toContain('class="shots-section"');
    expect(html).toContain('src="/screenshots/shoelace/showcase.png"');
    expect(html).toContain('id="shot-lightbox"');
    expect(html).toContain('href="https://shoelace.style/getting-started/overview"');
    expect(html).toContain("https://packagehub.dev/screenshots/shoelace/showcase.png");
    expect(html).toContain('class="lib-icon lib-icon-detail lib-icon-img"');
    expect(html).toContain('"image":"https://packagehub.dev/library-icons/shoelace.svg"');
    expect(html).not.toContain("None yet —");

    const dewHtml = await (await get("/libraries/dew")).text();
    expect(dewHtml).toContain('href="libtoolbox://library/d/dew"');
    expect(dewHtml).toContain('id="open-fallback"');
    expect(dewHtml).toContain("https://github.com/dev-centr/library-toolbox/releases/latest");
    expect(dewHtml).toContain("Download 1.2.3 (.tgz)");
    expect(dewHtml).toContain('"@type":"SoftwareSourceCode"');
    expect(dewHtml).toContain('"@type":"BreadcrumbList"');
    expect(dewHtml).toContain('class="lib-icon lib-icon-detail lib-icon-empty"');
    expect(dewHtml).toContain('None yet — <a href="/icons">how to add or create one</a>');
    expect(dewHtml).toContain("&lt;b&gt;bold&lt;/b&gt;");
    expect(dewHtml).not.toContain("<b>bold</b>");
    expect(dewHtml).not.toMatch(/\sstyle="/i);
  });

  it("renders the /icons guide page with resources, prompt copy, live missing list, and no inline styles", async () => {
    const res = await get("/icons");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('id="free-icons"');
    expect(html).toContain('id="free-ai"');
    expect(html).toContain('id="paid-services"');
    expect(html).toContain('id="meta-resources"');
    expect(html).toContain('id="talent-stores"');
    expect(html).toContain("https://lucide.dev");
    expect(html).toContain("https://www.recraft.ai");
    expect(html).toContain("https://thenounproject.com");
    expect(html).toContain("https://nonprofit-resources.org");
    expect(html).toContain("https://www.fiverr.com/categories/graphics-design/creative-logo-design");
    expect(html).toContain('data-copy="Minimalist flat geometric app icon');
    expect(html).toContain("1 of 4");
    expect(html).toContain("3 libraries currently showing the placeholder");
    expect(html).toContain('href="/libraries/dew"');
    const missingPart = html.slice(html.indexOf('id="missing-icons"'));
    expect(missingPart).toContain('href="/libraries/dew"');
    expect(missingPart).not.toContain('href="/libraries/shoelace"');
    expect(html).not.toMatch(/\sstyle="/i);
  });

  it("returns 404 pages for unknown libraries", async () => {
    expect((await get("/libraries/nope")).status).toBe(404);
    expect((await get("/no/such/page")).status).toBe(404);
  });

  it("publishes robots.txt and a sitemap with every library", async () => {
    expect(await (await get("/robots.txt")).text()).toContain("Sitemap: https://packagehub.dev/sitemap.xml");
    const xml = await (await get("/sitemap.xml")).text();
    expect(xml).toContain("<loc>https://packagehub.dev/libraries/dew</loc>");
    expect(xml).toContain("<loc>https://packagehub.dev/icons</loc>");
    expect(xml).toContain("<loc>https://packagehub.dev/</loc>");
  });

  it("redirects www to the apex", async () => {
    const res = await worker.fetch(new Request("https://www.packagehub.dev/libraries/dew?x=1"), E);
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("https://packagehub.dev/libraries/dew?x=1");
  });

  it("serves its own assets", async () => {
    expect((await get("/assets/site.css")).headers.get("Content-Type")).toContain("text/css");
    const js = await (await get("/assets/site.js")).text();
    expect(js).toContain("document.modelContext");
    expect(js).toContain("iconsGuide");
    expect(js).toContain("get_library_readme");
    expect(js).toContain("syncThemePictures");
    expect(js).toContain('localStorage.removeItem("ph-theme")');
  });

  it("renders localized README HTML inside a forge frame with outline, proxied image, Vary header, RTL, link-bar stripping, and XSS sanitization", async () => {
    const enRes = await get("/libraries/argus-demo", { headers: { "Accept-Language": "en-US,ja;q=0.8" } });
    expect(enRes.status).toBe(200);
    expect(enRes.headers.get("Vary")).toBe("Accept-Language");
    const enHtml = await enRes.text();
    expect(enHtml).toContain('class="readme-frame readme-forge-github"');
    expect(enHtml).toContain('data-forge="github"');
    expect(enHtml).toContain('class="readme-outline"');
    expect(enHtml).toContain("View on GitHub");
    expect(enHtml).toContain('lang="en"');
    expect(enHtml).toContain("Hello English.");
    expect(enHtml).not.toContain("languages:start");
    expect(enHtml).toContain(`/media/img/${logoHash}`);
    expect(enHtml).toContain('aria-label="README languages"');

    const arRes = await get("/libraries/argus-demo?lang=ar");
    const arHtml = await arRes.text();
    expect(arHtml).toContain('lang="ar" dir="rtl"');
    expect(arHtml).toContain("مرحبا");
    expect(arHtml).not.toContain("<script>alert(1)</script>");
    expect(arHtml).not.toContain("alert(1)");

    const missRes = await get("/libraries/argus-demo?lang=xx");
    const missHtml = await missRes.text();
    expect(missHtml).toContain('class="readme-fallback-note"');
    expect(missHtml).toContain("默认中文说明");
  });
});

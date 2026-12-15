import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/env";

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

beforeAll(async () => {
  const db = E.DB;
  await db.batch([
    db.prepare("INSERT INTO ecosystems (id, name, summary, sort) VALUES ('web','Web','Browser libraries',1), ('d','D','D GUI',2)"),
    db.prepare("INSERT INTO collections (id, ecosystem, name, summary, sort) VALUES ('web-components','web','Web components','',1), ('d-gui','d','D GUI toolkits','',1)"),
    db.prepare("INSERT INTO meta (key, value) VALUES ('revision', '200')"),
    db.prepare("INSERT INTO removed (id, revision) VALUES ('gone-lib', '150')"),
  ]);
  const rows = [
    lib("shoelace", { name: "Shoelace", summary: "A forward-thinking library of web components" }),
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
  ];
  for (const r of rows) {
    const search = [r.id, r.name, r.summary, r.ecosystem, r.tags_json].join(" ").toLowerCase();
    const cols = Object.keys(r);
    await db
      .prepare(`INSERT INTO libraries (${cols.join(", ")}, search_text, updated_at) VALUES (${cols.map(() => "?").join(", ")}, ?, ?)`)
      .bind(...cols.map((c) => (r as Record<string, unknown>)[c]), search, "2026-12-15T06:00:00.000Z")
      .run();
  }
});

describe("catalog API", () => {
  it("lists ecosystems with library counts", async () => {
    const res = await get("/api/catalog/v1/ecosystems");
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const body = (await res.json()) as { id: string; libraries: number }[];
    expect(body).toEqual([expect.objectContaining({ id: "web", libraries: 2 }), expect.objectContaining({ id: "d", libraries: 1 })]);
  });

  it("filters libraries by ecosystem, tag, collection and query, featured first", async () => {
    const all = (await (await get("/api/catalog/v1/libraries")).json()) as { items: { id: string }[]; total: number };
    expect(all.total).toBe(3);
    expect(all.items[0].id).toBe("dew");
    const byTag = (await (await get("/api/catalog/v1/libraries?tag=material")).json()) as { items: { id: string }[] };
    expect(byTag.items.map((i) => i.id)).toEqual(["material-web"]);
    const byEco = (await (await get("/api/catalog/v1/libraries?ecosystem=d")).json()) as { items: { id: string }[] };
    expect(byEco.items.map((i) => i.id)).toEqual(["dew"]);
    const byCol = (await (await get("/api/catalog/v1/libraries?collection=web-components")).json()) as { total: number };
    expect(byCol.total).toBe(2);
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
    expect(second.items).toHaveLength(1);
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
    expect(snap.libraries).toHaveLength(3);
    expect(snap.ecosystems).toHaveLength(2);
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
  });

  it("filters the HTML catalog with query parameters", async () => {
    const html = await (await get("/?ecosystem=d")).text();
    expect(html).toContain('href="/libraries/dew"');
    expect(html).not.toContain('href="/libraries/shoelace"');
  });

  it("renders a library page with the deep link, fallback, download and JSON-LD, escaping text", async () => {
    const html = await (await get("/libraries/dew")).text();
    expect(html).toContain('href="libtoolbox://library/d/dew"');
    expect(html).toContain('id="open-fallback"');
    expect(html).toContain("https://github.com/dev-centr/library-toolbox/releases/latest");
    expect(html).toContain("Download 1.2.3 (.tgz)");
    expect(html).toContain('"@type":"SoftwareSourceCode"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain("&lt;b&gt;bold&lt;/b&gt;");
    expect(html).not.toContain("<b>bold</b>");
  });

  it("returns 404 pages for unknown libraries", async () => {
    expect((await get("/libraries/nope")).status).toBe(404);
    expect((await get("/no/such/page")).status).toBe(404);
  });

  it("publishes robots.txt and a sitemap with every library", async () => {
    expect(await (await get("/robots.txt")).text()).toContain("Sitemap: https://packagehub.dev/sitemap.xml");
    const xml = await (await get("/sitemap.xml")).text();
    expect(xml).toContain("<loc>https://packagehub.dev/libraries/dew</loc>");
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
    expect(js).toContain('localStorage.removeItem("ph-theme")');
  });
});

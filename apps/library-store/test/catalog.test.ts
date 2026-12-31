import { GRAIN_HASH } from "../src/assets";
import { SITE_CSS_HASH } from "../src/css";
import { env } from "cloudflare:workers";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/env";
import { sha256Hex } from "../src/identity";
import worker from "../src/index";
import { readmeImageHash } from "../src/media";
import { computeRating } from "../src/ratings";

const E = env as unknown as Env;
const get = (path: string, init?: RequestInit) => worker.fetch(new Request(`https://packagehub.dev${path}`, init), E);

const lib = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: id,
  summary: `${id} summary`,
  ecosystem: "web",
  kind: "component",
  featured: 0,
  license: "MIT",
  repo: `https://github.com/example/${id}`,
  latest_version: "1.2.3",
  latest_published_at: "2026-10-01T00:00:00.000Z",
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
  card_thumb_json: "null",
  rating_overall: 0,
  rating_json: "null",
  publisher_id: "",
  revision: "100",
  ...over,
});

let logoHash = "";
const VERIFIED_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#B03931"/></svg>';
let verifiedSvgSha = "";

afterEach(() => {
  vi.restoreAllMocks();
});

beforeAll(async () => {
  const db = E.DB;
  logoHash = await readmeImageHash("https://raw.githubusercontent.com/Ray-lea/Argus/main/resources/logo.svg");
  verifiedSvgSha = await sha256Hex(new TextEncoder().encode(VERIFIED_SVG));
  await db.batch([
    db.prepare("INSERT INTO ecosystems (id, name, summary, sort) VALUES ('web','Web','Browser libraries',1), ('d','D','D GUI',2)"),
    db.prepare("INSERT INTO collections (id, ecosystem, name, summary, sort) VALUES ('web-components','web','Web components','',1), ('d-gui','d','D GUI toolkits','',1)"),
    db.prepare("INSERT INTO meta (key, value) VALUES ('revision', '200')"),
    db.prepare("INSERT INTO removed (id, revision) VALUES ('gone-lib', '150')"),
    db.prepare("INSERT INTO readme_images (hash, url, updated_at) VALUES (?1, ?2, '2026-12-28T00:00:00.000Z')").bind(
      logoHash,
      "https://raw.githubusercontent.com/Ray-lea/Argus/main/resources/logo.svg",
    ),
    db.prepare(
      `INSERT INTO publishers (id, name, url, icon_source_kind, icon_source_url, icon_resolved_url, identity_pin_json, updated_at)
       VALUES ('dlang-supplemental', 'dlang-supplemental', 'https://dlang-supplemental.github.io', 'identity',
               'https://dlang-supplemental.github.io/.well-known/identity.json', '',
               '{"role":"mark","colorway":"full"}', '2026-12-28T00:00:00.000Z')`,
    ),
    db.prepare(
      `INSERT INTO publishers (id, name, url, icon_source_kind, icon_source_url, icon_resolved_url, identity_pin_json, updated_at)
       VALUES ('shoelace-style', 'Shoelace / Web Awesome', 'https://webawesome.com', 'github-avatar',
               'https://github.com/shoelace-style.png?size=128', 'https://github.com/shoelace-style.png?size=128',
               'null', '2026-12-28T00:00:00.000Z')`,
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
      publisher_id: "shoelace-style",
      latest_published_at: "2025-03-11T00:00:00.000Z",
      card_thumb_json: JSON.stringify({
        url: "/screenshots/shoelace/card-thumb.webp",
        width: 640,
        height: 400,
        alt: "Shoelace demo preview",
        variants: [
          { url: "/screenshots/shoelace/card-thumb-264.webp?v=aaa", width: 264, height: 165 },
          { url: "/screenshots/shoelace/card-thumb-320.webp?v=bbb", width: 320, height: 200 },
          { url: "/screenshots/shoelace/card-thumb-520.webp?v=ccc", width: 520, height: 325 },
          { url: "/screenshots/shoelace/card-thumb.webp?v=ddd", width: 640, height: 400 },
        ],
      }),
      rating_overall: 4.8,
      rating_json: JSON.stringify({
        overall: 4.8,
        tier: "solid",
        kind: "component",
        scores: { completeness: 4.9, modernity: 4.6, maintenance: 4.9 },
        axes: [
          { key: "completeness", label: "Components & A11y", score: 4.9 },
          { key: "modernity", label: "Modern Architecture", score: 4.6 },
          { key: "maintenance", label: "Maintenance", score: 4.9 },
        ],
      }),
      demos_json: JSON.stringify([{ label: "Official Demo", url: "https://shoelace.style/" }]),
      examples_json: JSON.stringify([{ label: "Guide", url: "https://shoelace.style/getting-started/overview" }]),
      screenshots_json: JSON.stringify([
        { label: "Shoelace official demo", url: "/screenshots/shoelace/showcase.png", width: 1280, height: 800, alt: "Shoelace demo preview" },
      ]),
    }),
    lib("material-web", {
      kind: "utility",
      license: "LGPL-3.0-or-later",
      tags_json: JSON.stringify(["lit", "material", "oss"]),
      rating_overall: 3.9,
      latest_published_at: "2026-07-15T00:00:00.000Z",
      summary: "Material utility summary text",
    }),
    lib("dew", {
      ecosystem: "d",
      kind: "gui-engine",
      featured: 1,
      license: "BSL-1.0",
      publisher_id: "dlang-supplemental",
      latest_published_at: "2026-12-28T00:00:00.000Z",
      card_thumb_json: JSON.stringify({
        url: "/screenshots/dew/card-thumb.webp",
        width: 640,
        height: 197,
        alt: "dew headless preview",
      }),
      rating_overall: 4.6,
      rating_json: JSON.stringify({
        overall: 4.6,
        tier: "rising",
        kind: "gui-engine",
        scores: { completeness: 3.9, modernity: 4.9, maintenance: 4.9 },
        axes: [
          { key: "completeness", label: "Toolkit & Widgets", score: 3.9 },
          { key: "modernity", label: "Rendering & API", score: 4.9 },
          { key: "maintenance", label: "Maintenance", score: 4.9 },
        ],
      }),
      collections_json: JSON.stringify(["d-gui"]),
      tags_json: JSON.stringify(["dlang"]),
      revision: "200",
      summary: "Modern retained-mode GUI for D <b>bold</b>",
    }),
    lib("argus-demo", {
      name: "Argus Demo",
      repo: "https://github.com/Ray-lea/Argus",
      screenshots_json: JSON.stringify([
        { label: "Argus upstream preview", url: "https://example.org/argus-preview.png", width: 1200, height: 750, alt: "Argus preview" },
      ]),
      readmes_json: JSON.stringify(argusReadmes.map(({ content, ...meta }) => meta)),
      facts_json: JSON.stringify({ sources: ["GitHub"], fetchedAt: "2026-12-24T00:00:00.000Z", defaultBranch: "main" }),
    }),
  ];
  for (const r of rows) {
    const search = [r.id, r.name, r.summary, r.ecosystem, r.publisher_id, r.tags_json].join(" ").toLowerCase();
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
  it("lists ecosystems and publishers with library counts", async () => {
    const res = await get("/api/catalog/v1/ecosystems");
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const body = (await res.json()) as { id: string; libraries: number }[];
    expect(body).toEqual([expect.objectContaining({ id: "web", libraries: 3 }), expect.objectContaining({ id: "d", libraries: 1 })]);

    const pubs = (await (await get("/api/catalog/v1/publishers")).json()) as { id: string; identityVerified: boolean; libraries: number; iconUrl: string }[];
    expect(pubs).toEqual([
      expect.objectContaining({ id: "dlang-supplemental", identityVerified: true, libraries: 1, iconUrl: "/media/org-icon/dlang-supplemental" }),
      expect.objectContaining({ id: "shoelace-style", identityVerified: false, libraries: 1, iconUrl: "/media/org-icon/shoelace-style" }),
    ]);
  });

  it("filters libraries by ecosystem, tag, collection, publisher, sort and query", async () => {
    const all = (await (await get("/api/catalog/v1/libraries")).json()) as { items: { id: string }[]; total: number };
    expect(all.total).toBe(4);
    expect(all.items[0].id).toBe("dew");
    const byTag = (await (await get("/api/catalog/v1/libraries?tag=material")).json()) as { items: { id: string }[] };
    expect(byTag.items.map((i) => i.id)).toEqual(["material-web"]);
    const byEco = (await (await get("/api/catalog/v1/libraries?ecosystem=d")).json()) as { items: { id: string }[] };
    expect(byEco.items.map((i) => i.id)).toEqual(["dew"]);
    const byPub = (await (await get("/api/catalog/v1/libraries?publisher=dlang-supplemental")).json()) as { items: { id: string }[] };
    expect(byPub.items.map((i) => i.id)).toEqual(["dew"]);
    const byRating = (await (await get("/api/catalog/v1/libraries?sort=rating")).json()) as { items: { id: string }[] };
    expect(byRating.items[0].id).toBe("shoelace");
    const byRising = (await (await get("/api/catalog/v1/libraries?sort=rising")).json()) as { items: { id: string }[] };
    expect(byRising.items[0].id).toBe("dew");
    const bySolid = (await (await get("/api/catalog/v1/libraries?sort=solid")).json()) as { items: { id: string }[] };
    expect(bySolid.items[0].id).toBe("shoelace");
    const byRecent = (await (await get("/api/catalog/v1/libraries?sort=recent")).json()) as { items: { id: string }[] };
    expect(byRecent.items[0].id).toBe("dew");
    const byArch = await get("/api/catalog/v1/libraries?sort=architecture");
    expect(byArch.status).toBe(200);
    const byLocal = await get("/api/catalog/v1/libraries?sort=rating&scope=local");
    expect(byLocal.status).toBe(200);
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

  it("returns details with deep links, install snippets, rating, publisher, and versions", async () => {
    const d = (await (await get("/api/catalog/v1/libraries/dew")).json()) as Record<string, any>;
    expect(d.deepLinks).toEqual({ libtoolbox: "libtoolbox://library/d/dew", packagehub: "packagehub://library/d/dew" });
    expect(d.packagehubUrl).toBe("https://packagehub.dev/libraries/dew");
    expect(d.versions).toHaveLength(2);
    expect(d.install[0].manager).toBe("npm");
    expect(d.kind).toBe("gui-engine");
    expect(d.rating.overall).toBe(4.6);
    expect(d.publisher.id).toBe("dlang-supplemental");
    expect(d.publisher.identityVerified).toBe(true);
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

  it("reports changes and removals since a revision, and serves a snapshot with publishers", async () => {
    const ch = (await (await get("/api/catalog/v1/changes?since=120")).json()) as Record<string, unknown>;
    expect(ch).toMatchObject({ changed: ["dew"], removed: ["gone-lib"], revision: "200" });
    expect((await get("/api/catalog/v1/changes?since=abc")).status).toBe(400);
    const snap = (await (await get("/api/catalog/v1/snapshot")).json()) as { libraries: unknown[]; ecosystems: unknown[]; publishers: unknown[] };
    expect(snap.libraries).toHaveLength(4);
    expect(snap.ecosystems).toHaveLength(2);
    expect(snap.publishers).toHaveLength(2);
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

describe("README image proxy and passive org icon proxy", () => {
  it("rejects malformed or unindexed hashes (SSRF guard)", async () => {
    expect((await get("/media/img/not-a-hash")).status).toBe(404);
    expect((await get("/media/img/000000000000000000000000")).status).toBe(404);
    expect((await get("/media/org-icon/nonexistent-org")).status).toBe(404);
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

  it("resolves and SHA-256 verifies Identity org icons at /media/org-icon/:id", async () => {
    const manifest = {
      spec: "1",
      name: "dlang-supplemental",
      url: "https://dlang-supplemental.github.io",
      use: { default: "mark" },
      resources: [
        {
          id: "mark",
          role: "mark",
          colorway: "full",
          variants: [
            {
              id: "mark",
              tag: "1",
              mediaType: "image/svg+xml",
              url: "https://dlang-supplemental.github.io/.well-known/identity/mark/1.svg",
              sha256: verifiedSvgSha,
              default: true,
            },
          ],
        },
      ],
    };
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(manifest), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(VERIFIED_SVG, { status: 200, headers: { "Content-Type": "image/svg+xml" } }));

    const res = await get("/media/org-icon/dlang-supplemental");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Icon-Source")).toBe("identity");
    expect(res.headers.get("X-Icon-SHA256")).toBe(verifiedSvgSha);
    expect(res.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("rejects Identity org icons on SHA-256 mismatch", async () => {
    const manifest = {
      spec: "1",
      name: "dlang-supplemental",
      url: "https://dlang-supplemental.github.io",
      use: { default: "mark" },
      resources: [
        {
          id: "mark",
          role: "mark",
          colorway: "full",
          variants: [
            {
              id: "mark",
              tag: "1",
              mediaType: "image/svg+xml",
              url: "https://dlang-supplemental.github.io/.well-known/identity/mark/1.svg",
              sha256: "0".repeat(64),
              default: true,
            },
          ],
        },
      ],
    };
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(manifest), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(VERIFIED_SVG, { status: 200, headers: { "Content-Type": "image/svg+xml" } }));

    // Use a separate cache-bypassing HEAD request so previous cached GET doesn't hide the check.
    const res = await get("/media/org-icon/dlang-supplemental", { method: "HEAD" });
    expect(res.status).toBe(502);
    expect(await res.text()).toContain("SHA-256 mismatch");
  });

  it("proxies direct GitHub org avatar icons safely", async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(pngBytes, { status: 200, headers: { "Content-Type": "image/png" } }),
    );
    const res = await get("/media/org-icon/shoelace-style");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(res.headers.get("X-Icon-Source")).toBe("github-avatar");
  });

  it("auto-caches upstream card previews in D1 at /media/preview/:id", async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(pngBytes, { status: 200, headers: { "Content-Type": "image/png" } }),
    );

    const first = await get("/media/preview/argus-demo", { method: "HEAD" });
    expect(first.status).toBe(200);
    expect(first.headers.get("X-Preview-Cache")).toBe("auto-cached");
    expect(spy).toHaveBeenCalledTimes(1);

    // Second request (HEAD bypasses edge cache) must hit D1 BLOB with 0 upstream fetches.
    const second = await get("/media/preview/argus-demo", { method: "HEAD" });
    expect(second.status).toBe(200);
    expect(second.headers.get("X-Preview-Cache")).toBe("d1");
    expect(second.headers.get("Content-Type")).toBe("image/png");
    expect(spy).toHaveBeenCalledTimes(1);

    // Tiered preview query param (?w=264) succeeds without mutating the 640w D1 BLOB.
    spy.mockResolvedValueOnce(new Response(pngBytes, { status: 200, headers: { "Content-Type": "image/png" } }));
    const tierRes = await get("/media/preview/argus-demo?w=264", { method: "HEAD" });
    expect(tierRes.status).toBe(200);
    expect(tierRes.headers.get("X-Preview-Cache")).toBe("tier-264");
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe("Library Store pages", () => {
  it("renders visual cards with screenshot previews, subdivided stars, org badges, and non-visual summaries", async () => {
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
    expect(html).toContain('class="lib-icon-x"');
    // Visual cards show screenshot preview with resting-lanczos srcset/sizes instead of textual summary
    expect(html).toContain('src="/screenshots/shoelace/card-thumb.webp"');
    expect(html).toContain('srcset="/screenshots/shoelace/card-thumb-264.webp?v=aaa 264w, /screenshots/shoelace/card-thumb-320.webp?v=bbb 320w, /screenshots/shoelace/card-thumb-520.webp?v=ccc 520w, /screenshots/shoelace/card-thumb.webp?v=ddd 640w"');
    expect(html).toContain('sizes="(max-width: 607px) calc(100vw - 66px), (max-width: 860px) calc(50vw - 50px), (max-width: 1191px) calc(50vw - 182px), 256px"');
    expect(html).toContain('src="/screenshots/dew/card-thumb.webp"');
    expect(html).toContain('src="/media/preview/argus-demo"');
    expect(html).toContain('/media/preview/argus-demo?w=264 264w');
    expect(html).toContain('class="card-preview is-wide"');
    expect(html).toContain(`/assets/site.css?v=${SITE_CSS_HASH}`);
    expect(html).not.toContain("A forward-thinking library of web components");
    // Non-visual utility card keeps textual summary
    expect(html).toContain("Material utility summary text");
    // Subdivided star ratings and tiers
    expect(html).toContain('class="stars-svg stars-sm"');
    expect(html).toContain('tier-rising');
    expect(html).toContain('tier-solid');
    // Top-right org badges inside .card-top (so they don't narrow .card-meta)
    expect(html).toContain('src="/media/org-icon/dlang-supplemental"');
    expect(html).toContain('class="org-badge is-verified"');
    expect(html).toMatch(/<div class="card-top">[\s\S]*?<a class="org-badge is-verified"/);
    // Long license fades at trailing edge; two-line tag quota wrapper & OSS badge
    expect(html).toContain('class="meta-license-text is-faded">LGPL-3.0-or-later');
    expect(html).toContain('class="meta-license-text">MIT');
    expect(html).toContain('class="card-tags-wrap"');
    expect(html).toContain('class="card card-visual card-featured"');
    expect(html).toContain('class="tag-oss"');
    expect(html).toContain('>OSS</a>');
    // Sort bar
    expect(html).toContain('aria-label="Sort libraries"');
    expect(html).toContain("New &amp; Rising");
    expect(html).toContain("Solid Picks");
    expect(html).toContain('href="/icons"');
    expect(html).toContain('<link rel="preload" as="font" type="font/woff2" href="/fonts/inter-latin-opsz-normal.woff2" crossorigin>');
    expect(html).toContain('<link rel="preload" as="font" type="font/woff2" href="/fonts/dm-sans-latin-opsz-normal.woff2" crossorigin>');
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).not.toContain("fonts.gstatic.com");
    expect(html).toContain('class="select-wrap"');
    expect(html).toContain('class="select-caret"');
    expect(html).not.toContain('>PH<');
    expect(html).not.toMatch(/\sstyle="/i);
    const css = await (await get("/assets/site.css")).text();
    expect(css).toContain(".select-wrap");
    expect(css).toContain("appearance: none");
  });

  it("filters the HTML catalog with ecosystem, publisher, and sort query parameters", async () => {
    const html = await (await get("/?ecosystem=d")).text();
    expect(html).toContain('href="/libraries/dew"');
    expect(html).not.toContain('href="/libraries/shoelace"');

    const pubHtml = await (await get("/?publisher=dlang-supplemental")).text();
    expect(pubHtml).toContain('class="publisher-banner"');
    expect(pubHtml).toContain('href="/libraries/dew"');
    expect(pubHtml).not.toContain('href="/libraries/shoelace"');
  });

  it("renders a library page with rating breakdown meters, publisher badge, official demo link, screenshots gallery, and JSON-LD", async () => {
    const html = await (await get("/libraries/shoelace")).text();
    expect(html).toContain('class="btn btn-demo"');
    expect(html).toContain('href="https://shoelace.style/"');
    expect(html).toContain('class="shots-section"');
    expect(html).toContain('src="/screenshots/shoelace/showcase.png"');
    expect(html).toContain('id="shot-lightbox"');
    expect(html).toContain('class="rating-card"');
    expect(html).toContain('<meter class="axis-meter"');
    expect(html).toContain("Components &amp; A11y");
    expect(html).toContain('class="analytics-deck"');
    expect(html).toContain('class="seg-bar-svg"');
    expect(html).toContain('class="seg-legend-btn"');
    expect(html).toContain('href="/libraries/shoelace/analytics/maintenance"');
    expect(html).toContain('data-full-label="');
    expect(html).toContain('class="seg-legend-main"');
    expect(html).toContain('class="seg-legend-metrics"');
    expect(html).toContain('class="radar-svg"');
    expect(html).not.toMatch(/\sstyle="/i);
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
    expect(dewHtml).toContain('class="lib-icon-x"');
    expect(dewHtml).toContain("Toolkit &amp; Widgets");
    expect(dewHtml).toContain('class="analytics-deck"');
    expect(dewHtml).toContain('class="seg-bar-svg"');
    expect(dewHtml).toContain('class="radar-svg"');
    expect(dewHtml).toContain('badge-verified" href="/icons#org-icons"');
    expect(dewHtml).toContain('None yet — <a href="/icons">how to add or create one</a>');
    expect(dewHtml).toContain("&lt;b&gt;bold&lt;/b&gt;");
    expect(dewHtml).not.toContain("<b>bold</b>");
    expect(dewHtml).not.toMatch(/\sstyle="/i);
  });

  it("renders the /icons guide page with Identity protocol docs, live publishers, resources, and no inline styles", async () => {
    const res = await get("/icons");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('id="org-icons"');
    expect(html).toContain("/.well-known/identity.json");
    expect(html).toContain("https://docs.devcentr.org/identity/");
    expect(html).toContain("2 publishers in the catalog");
    expect(html).toContain('href="/?publisher=dlang-supplemental"');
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

  it("serves its own assets with immutable caching on matching version hash", async () => {
    const verCss = await get(`/assets/site.css?v=${SITE_CSS_HASH}`);
    expect(verCss.headers.get("Content-Type")).toContain("text/css");
    expect(verCss.headers.get("Cache-Control")).toContain("immutable");
    const cssText = await verCss.text();
    expect(cssText).toContain('font-family: "Inter Variable"');
    expect(cssText).toContain('font-family: "DM Sans Variable"');
    expect(cssText).toContain(`/assets/grain.svg?v=${GRAIN_HASH}`);
    expect(cssText).toContain("/textures/granite-r0.webp?v=");
    expect(cssText).toContain("/textures/granite-fx-r270.webp?v=");
    expect(cssText).toContain("--hero-bg:");
    expect(cssText).toContain("--hero-edge:");
    expect(cssText).toContain("--footer-fade-angle:");
    expect(cssText).not.toContain(".card.card-featured .card-foot");
    expect(cssText).toContain(
      ".card.card-featured { border-color: var(--border-strong); border-radius: 14px 6px 12px 8px; box-shadow: 3px 3px 0 var(--shadow-offset-accent); }",
    );
    expect(cssText).not.toContain("fonts.googleapis.com");
    const grain = await get(`/assets/grain.svg?v=${GRAIN_HASH}`);
    expect(grain.status).toBe(200);
    expect(grain.headers.get("Content-Type")).toContain("image/svg+xml");
    expect(grain.headers.get("Cache-Control")).toContain("immutable");
    expect(await grain.text()).toContain("<feTurbulence");
    const unvCss = await get("/assets/site.css");
    expect(unvCss.headers.get("Cache-Control")).toContain("max-age=300");
    const svg = await (await get("/assets/brand-mark.svg")).text();
    expect(svg).toContain("<svg");
    const fav = await (await get("/favicon.svg")).text();
    expect(fav).toContain("<svg");
    const js = await (await get("/assets/site.js")).text();
    expect(js).toContain("document.modelContext");
    expect(js).toContain("iconsGuide");
    expect(js).toContain("get_library_readme");
    expect(js).toContain("syncThemePictures");
    expect(js).not.toContain("--hero-edge");
    expect(js).toContain("--footer-fade-angle");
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

describe("Light/dark and theme variant screenshot switching", () => {
  beforeAll(async () => {
    const db = E.DB;
    const multiShots = [
      { label: "Violet Light", url: "/screenshots/m3/violet-light.png", width: 1080, height: 740, alt: "Violet light", mode: "light", theme: "violet", themeName: "Violet", swatches: ["#6750A4"] },
      { label: "Violet Dark", url: "/screenshots/m3/violet-dark.png", width: 1080, height: 740, alt: "Violet dark", mode: "dark", theme: "violet", themeName: "Violet", swatches: ["#6750A4"] },
      { label: "Cobalt Light", url: "/screenshots/m3/cobalt-light.png", width: 1080, height: 740, alt: "Cobalt light", mode: "light", theme: "cobalt", themeName: "Cobalt", swatches: ["#4B8BFF", "#1B2A4A"] },
      { label: "Cobalt Dark", url: "/screenshots/m3/cobalt-dark.png", width: 1080, height: 740, alt: "Cobalt dark", mode: "dark", theme: "cobalt", themeName: "Cobalt", swatches: ["#4B8BFF", "#1B2A4A"] },
      { label: "Emerald Light", url: "/screenshots/m3/emerald-light.png", width: 1080, height: 740, alt: "Emerald light", mode: "light", theme: "emerald", themeName: "Emerald", swatches: ["#0F9D58", "#B7F3C9", "#00391C"] },
    ];
    const modeOnlyShots = [
      { label: "Overview Light", url: "/screenshots/dui-mode/light.png", width: 1280, height: 820, alt: "Overview light", mode: "light" },
      { label: "Overview Dark", url: "/screenshots/dui-mode/dark.png", width: 1280, height: 820, alt: "Overview dark", mode: "dark" },
    ];
    const rows = [
      lib("m3-themes", {
        name: "M3 Themes",
        ecosystem: "d",
        kind: "theme",
        collections_json: JSON.stringify(["d-gui"]),
        card_thumb_json: JSON.stringify({
          url: "/screenshots/m3/card-thumb.webp?v=l1",
          width: 640,
          height: 439,
          alt: "M3 light preview",
          variants: [
            { url: "/screenshots/m3/card-thumb-264.webp?v=l2", width: 264, height: 181 },
            { url: "/screenshots/m3/card-thumb.webp?v=l1", width: 640, height: 439 },
          ],
          dark: {
            url: "/screenshots/m3/card-thumb-dark.webp?v=d1",
            width: 640,
            height: 439,
            alt: "M3 dark preview",
            variants: [
              { url: "/screenshots/m3/card-thumb-dark-264.webp?v=d2", width: 264, height: 181 },
              { url: "/screenshots/m3/card-thumb-dark.webp?v=d1", width: 640, height: 439 },
            ],
          },
        }),
        screenshots_json: JSON.stringify(multiShots),
      }),
      lib("dui-mode-only", {
        name: "DUI Mode Only",
        ecosystem: "d",
        kind: "gui-engine",
        collections_json: JSON.stringify(["d-gui"]),
        card_thumb_json: JSON.stringify({
          url: "/screenshots/dui-mode/card-thumb.webp",
          width: 640,
          height: 410,
          alt: "DUI mode light",
          dark: {
            url: "/screenshots/dui-mode/card-thumb-dark.webp",
            width: 640,
            height: 410,
            alt: "DUI mode dark",
          },
        }),
        screenshots_json: JSON.stringify(modeOnlyShots),
      }),
    ];
    for (const r of rows) {
      const search = [r.id, r.name, r.summary, r.ecosystem].join(" ").toLowerCase();
      const cols = Object.keys(r);
      await db
        .prepare(`INSERT INTO libraries (${cols.join(", ")}, search_text, updated_at) VALUES (${cols.map(() => "?").join(", ")}, ?, ?)`)
        .bind(...cols.map((c) => (r as Record<string, unknown>)[c]), search, "2026-12-28T00:00:00.000Z")
        .run();
    }
  });

  afterAll(async () => {
    await E.DB.prepare("DELETE FROM libraries WHERE id IN ('m3-themes', 'dui-mode-only')").run();
  });

  it("renders light/dark + mono/duo/trio swatch dot switcher and name readout on details page with zero inline styles", async () => {
    const html = await (await get("/libraries/m3-themes")).text();
    expect(html).toContain('data-shot-controls');
    expect(html).toContain('class="shot-mode-switch"');
    expect(html).toContain('class="shot-theme-picker"');
    expect(html).toContain('class="theme-dot theme-dot-mono is-active"');
    expect(html).toContain('class="theme-dot theme-dot-duo"');
    expect(html).toContain('class="theme-dot theme-dot-trio"');
    expect(html).toContain('data-theme-name="Violet"');
    expect(html).toContain('data-theme-name="Cobalt"');
    expect(html).toContain('data-theme-name="Emerald"');
    expect(html).toContain('<output class="shot-theme-name" data-shot-theme-name aria-live="polite">Violet</output>');
    expect(html).toContain('class="shot-card is-filtered-out"');
    expect(html).toContain('data-shot-mode="dark"');
    expect(html).not.toMatch(/\sstyle="/i);
  });

  it("renders light/dark switcher without theme picker for mode-only libraries", async () => {
    const html = await (await get("/libraries/dui-mode-only")).text();
    expect(html).toContain('data-shot-controls');
    expect(html).toContain('class="shot-mode-switch"');
    expect(html).not.toContain('class="shot-theme-picker"');
    expect(html).not.toContain("theme-dot");
    expect(html).not.toMatch(/\sstyle="/i);
  });

  it("omits shot controls for single-screenshot libraries", async () => {
    const html = await (await get("/libraries/shoelace")).text();
    expect(html).not.toContain("data-shot-controls");
    expect(html).not.toContain("shot-theme-picker");
    expect(html).not.toContain("shot-mode-switch");
  });

  it("renders light/dark-only preview toggle on directory page and swaps dual-mode cards on ?preview=dark", async () => {
    const lightHtml = await (await get("/")).text();
    expect(lightHtml).toContain("data-search-dock-sentinel");
    expect(lightHtml).toContain("data-search-dock");
    expect(lightHtml).toContain('class="preview-mode-switch search-dock-preview"');
    expect((lightHtml.match(/data-preview-switch/g) ?? []).length).toBe(2);
    expect(lightHtml).toContain('class="preview-mode-switch"');
    expect(lightHtml).toContain("data-preview-switch");
    expect(lightHtml).toContain('data-preview-mode="light"');
    expect(lightHtml).toContain('data-preview-mode="dark"');
    expect(lightHtml).not.toContain("theme-dot");
    expect(lightHtml).toContain('data-preview-dual="true"');
    expect(lightHtml).toContain('data-dark-src="/screenshots/m3/card-thumb-dark.webp?v=d1"');
    expect(lightHtml).toContain('data-dark-srcset="/screenshots/m3/card-thumb-dark-264.webp?v=d2 264w, /screenshots/m3/card-thumb-dark.webp?v=d1 640w"');
    // Single-mode card (shoelace) stays untouched without dual attributes
    const shoelaceIdx = lightHtml.indexOf('src="/screenshots/shoelace/card-thumb.webp"');
    expect(shoelaceIdx).toBeGreaterThan(-1);
    const shoelaceTag = lightHtml.slice(shoelaceIdx, lightHtml.indexOf(">", shoelaceIdx));
    expect(shoelaceTag).not.toContain("data-preview-dual");
    expect(lightHtml).not.toMatch(/\sstyle="/i);

    const emptyHtml = await (await get("/?q=zzz-no-such-library")).text();
    expect(emptyHtml).toContain("data-search-dock");
    expect(emptyHtml).not.toContain("search-dock-preview");

    const darkHtml = await (await get("/?preview=dark")).text();
    expect(darkHtml).toContain('data-explicit-preview="dark"');
    expect(darkHtml).toContain('src="/screenshots/m3/card-thumb-dark.webp?v=d1"');
    expect(darkHtml).toContain('src="/screenshots/dui-mode/card-thumb-dark.webp"');
    expect(darkHtml).toContain('src="/screenshots/shoelace/card-thumb.webp"');
  });

  it("exposes preview.dark and screenshot theme metadata via catalog API", async () => {
    const d = (await (await get("/api/catalog/v1/libraries/m3-themes")).json()) as Record<string, any>;
    expect(d.preview.dark.url).toBe("/screenshots/m3/card-thumb-dark.webp?v=d1");
    expect(d.preview.dark.variants).toHaveLength(2);
    expect(d.screenshots[2]).toMatchObject({
      mode: "light",
      theme: "cobalt",
      themeName: "Cobalt",
      swatches: ["#4B8BFF", "#1B2A4A"],
    });
  });

  it("serves JS boot and site scripts with screenshot and preview switcher hooks", async () => {
    const boot = await (await get("/assets/theme-boot.js")).text();
    expect(boot).toContain('classList.add("js")');
    const js = await (await get("/assets/site.js")).text();
    expect(js).toContain("data-preview-switch");
    expect(js).toContain("data-shot-controls");
    expect(js).toContain("is-filtered-out");
    expect(js).toContain("is-previewing");
    expect(js).toContain("seg-tooltip");
    expect(js).toContain("data-explain-retry");
    expect(js).toContain("data-search-dock");
    expect(js).toContain("data-search-dock-sentinel");
    expect(js).toContain("is-hidden");
    expect(js).toContain("is-revealed");
    expect(js).toContain('querySelectorAll("[data-preview-switch]")');

    const css = await (await get("/assets/site.css")).text();
    expect(css).toContain(".search-dock");
    expect(css).toContain(".search-dock.is-stuck.is-hidden");
    expect(css).toContain(".search-dock.is-stuck.is-revealed");
  });

  it("renders per-axis analytics explanation pages, breakout criteria, redirects, and 404s", async () => {
    const rating5 = computeRating({
      kind: "component",
      rawScores: { architecture: 4.6, capabilities: 4.4, integration: 4.2, coverage: 4.5, maintenance: 4.8 },
      capabilities: { styling: "css-tokens", ssr: "first-class", a11y: "full-aria", superseded: false },
      takeaway: "Solid modern web component foundation.",
    });
    await E.DB.prepare(
      `INSERT INTO libraries (
         id, name, summary, description, ecosystem, kind, collections_json, tags_json, icon,
         repo, homepage, screenshots_json, demos_json, examples_json, related_json, demo_run_json,
         download_json, versions_json, install_json, registries_json, readmes_json, facts_json,
         card_thumb_json, rating_overall, rating_json, publisher_id, latest_version, latest_published_at,
         license, featured, search_text, revision, updated_at
       ) VALUES (
         ?1, 'Axis Demo', '5-axis analytics fixture', '', 'web', 'component', '["web-components"]', '["lit"]', '',
         'https://github.com/example/axis-demo', '', '[]', '[]', '[]', '[]', 'null',
         'null', '[]', '[]', '[]', '[]', '{}',
         'null', ?2, ?3, '', '1.0.0', '2026-10-01T00:00:00.000Z',
         'MIT', 0, 'axis demo web', '200', '2026-12-28T00:00:00.000Z'
       )`,
    )
      .bind("axis-demo", rating5.overall, JSON.stringify(rating5))
      .run();

    try {
      const rootRes = await get("/libraries/axis-demo/analytics", { redirect: "manual" });
      expect(rootRes.status).toBe(302);
      expect(rootRes.headers.get("Location")).toBe("https://packagehub.dev/libraries/axis-demo#analytics");

      const pageRes = await get("/libraries/axis-demo/analytics/architecture");
      expect(pageRes.status).toBe(200);
      const html = await pageRes.text();
      expect(html).toContain("Architectural Analytics");
      expect(html).toContain("Score Math &amp; Weighting");
      expect(html).toContain("Breakout Criteria");
      expect(html).toContain("Applied Weight Modifiers");
      expect(html).toContain("Score Band Reference");
      expect(html).toContain("Structured Analysis");
      expect(html).toContain("GEMINI_API_KEY");
      expect(html).toContain('"@type":"TechArticle"');
      expect(html).toContain('class="axis-tabs"');
      expect(html).toContain('href="/libraries/axis-demo/analytics/maintenance"');
      expect(html).not.toMatch(/\sstyle="/i);

      const badAxis = await get("/libraries/axis-demo/analytics/nonexistent");
      expect(badAxis.status).toBe(404);
      const missingLib = await get("/libraries/does-not-exist/analytics/architecture");
      expect(missingLib.status).toBe(404);
    } finally {
      await E.DB.prepare("DELETE FROM libraries WHERE id = ?1").bind("axis-demo").run();
    }
  });

  it("generates, escapes, caches in D1, and serves Gemini scoring explanations with error fallback", async () => {
    const rating5 = computeRating({
      kind: "component",
      rawScores: { architecture: 4.4, capabilities: 4.1, integration: 4.0, coverage: 4.3, maintenance: 4.5 },
      capabilities: { styling: "css-in-js", ssr: "first-class", a11y: "full-aria" },
      takeaway: "Mature component API with runtime styling trade-off.",
    });
    await E.DB.prepare(
      `INSERT INTO libraries (
         id, name, summary, description, ecosystem, kind, collections_json, tags_json, icon,
         repo, homepage, screenshots_json, demos_json, examples_json, related_json, demo_run_json,
         download_json, versions_json, install_json, registries_json, readmes_json, facts_json,
         card_thumb_json, rating_overall, rating_json, publisher_id, latest_version, latest_published_at,
         license, featured, search_text, revision, updated_at
       ) VALUES (
         ?1, 'Gemini Demo', 'Gemini test fixture', '', 'web', 'component', '["web-components"]', '["lit"]', '',
         'https://github.com/example/gemini-demo', '', '[]', '[]', '[]', '[]', 'null',
         'null', '[]', '[]', '[]', '[]', '{}',
         'null', ?2, ?3, '', '1.0.0', '2026-10-01T00:00:00.000Z',
         'MIT', 0, 'gemini demo web', '200', '2026-12-28T00:00:00.000Z'
       )`,
    )
      .bind("gemini-demo", rating5.overall, JSON.stringify(rating5))
      .run();

    const geminiEnv: Env = { ...E, GEMINI_API_KEY: "test-gemini-key", GEMINI_MODEL: "gemini-3.5-flash-lite" };
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      summary: "Gemini explains <script>alert(1)</script> score math cleanly.",
                      strengths: ["Strong semantic foundation."],
                      gaps: ["Minor hydration trade-off."],
                      criterionNotes: [
                        {
                          criterionId: "comp-arch-styling",
                          note: "Styling model aligns with catalog facts.",
                        },
                      ],
                      recommendation: "Good fit for modern web apps.",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    try {
      // First request calls Gemini and caches in D1
      const firstRes = await worker.fetch(new Request("https://packagehub.dev/libraries/gemini-demo/analytics/architecture"), geminiEnv);
      expect(firstRes.status).toBe(200);
      const firstHtml = await firstRes.text();
      expect(firstHtml).toContain("Gemini AI · gemini-3.5-flash-lite");
      expect(firstHtml).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
      expect(firstHtml).not.toContain("<script>alert(1)</script>");
      expect(firstHtml).toContain("Styling model aligns with catalog facts.");
      expect(firstHtml).not.toMatch(/\sstyle="/i);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
      expect(String(calledUrl)).toContain("generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
      const reqHeaders = new Headers((calledInit as RequestInit)?.headers);
      expect(reqHeaders.get("x-goog-api-key")).toBe("test-gemini-key");
      const reqBody = JSON.parse(String((calledInit as RequestInit)?.body));
      expect(reqBody.generationConfig.responseMimeType).toBe("application/json");
      expect(reqBody.generationConfig.responseSchema).toBeTruthy();

      // Second request hits D1 cache with zero extra fetch calls
      const cachedRes = await worker.fetch(new Request("https://packagehub.dev/libraries/gemini-demo/analytics/architecture"), geminiEnv);
      const cachedHtml = await cachedRes.text();
      expect(cachedHtml).toContain("Gemini AI · gemini-3.5-flash-lite (cached)");
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // API endpoint returns cached structured JSON
      const apiRes = await worker.fetch(new Request("https://packagehub.dev/api/catalog/v1/libraries/gemini-demo/analytics/architecture"), geminiEnv);
      expect(apiRes.status).toBe(200);
      const apiJson = (await apiRes.json()) as Record<string, any>;
      expect(apiJson.explanation.source).toBe("gemini-cached");
      expect(apiJson.criteria).toHaveLength(4);
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // Upstream 500 falls back cleanly with retry button
      fetchSpy.mockResolvedValueOnce(new Response("upstream error", { status: 500 }));
      const errRes = await worker.fetch(new Request("https://packagehub.dev/libraries/gemini-demo/analytics/capabilities"), geminiEnv);
      expect(errRes.status).toBe(200);
      const errHtml = await errRes.text();
      expect(errHtml).toContain("Structured Analysis");
      expect(errHtml).toContain("data-explain-retry");
      expect(errHtml).not.toMatch(/\sstyle="/i);
    } finally {
      await E.DB.prepare("DELETE FROM analysis_explanations WHERE library_id = ?1").bind("gemini-demo").run();
      await E.DB.prepare("DELETE FROM libraries WHERE id = ?1").bind("gemini-demo").run();
    }
  });
});

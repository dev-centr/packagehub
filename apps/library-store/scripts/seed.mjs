#!/usr/bin/env node
// Seed the PackageHub Library Store catalog (D1 database "packagehub-catalog").
//
//   node scripts/seed.mjs                  read facts from registries, write seed/catalog.json and seed/out/seed.sql
//   node scripts/seed.mjs --offline        rebuild seed/out/seed.sql from seed/catalog.json without fetching
//   node scripts/seed.mjs --apply local    ...then apply it to the local (wrangler dev) database
//   node scripts/seed.mjs --apply remote   ...then apply it to the deployed database
//
// The curated list is seed/libraries.kdl. Every fact (summary, license, versions, dates,
// download URLs) comes from npm, pub.dev, the DUB registry or GitHub at seed time.
// Running it again is safe: rows are upserted, and a library's revision only moves when its facts change.
// GitHub requests use GITHUB_TOKEN, or "gh auth token" when gh is signed in.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseKdl } from "./kdl-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, "..");
const seedDir = join(appDir, "seed");
const outDir = join(seedDir, "out");
const DB_NAME = "packagehub-catalog";
const SITE_URL = "https://packagehub.dev";
const MAX_VERSIONS = 10;

const argv = process.argv.slice(2);
const offline = argv.includes("--offline");
const applyIdx = argv.indexOf("--apply");
const applyTarget = applyIdx >= 0 ? argv[applyIdx + 1] : undefined;
if (applyTarget && !["local", "remote"].includes(applyTarget)) {
  console.error("--apply takes local or remote");
  process.exit(2);
}

// ---------- curated list ----------
function readCuration() {
  const nodes = parseKdl(readFileSync(join(seedDir, "libraries.kdl"), "utf8"));
  const ecosystems = [];
  const collections = [];
  const libraries = [];
  for (const n of nodes) {
    if (n.name === "ecosystem") ecosystems.push({ id: n.args[0], name: n.props.name, summary: n.props.summary ?? "", sort: n.props.sort ?? 0 });
    else if (n.name === "collection")
      collections.push({ id: n.args[0], ecosystem: n.props.ecosystem, name: n.props.name, summary: n.props.summary ?? "", sort: n.props.sort ?? 0 });
    else if (n.name === "library") {
      const lib = { id: n.args[0], name: n.props.display ?? n.args[0], ecosystem: n.props.ecosystem, collections: [], tags: [], featured: false };
      for (const c of n.children) {
        if (c.name === "npm" || c.name === "pub" || c.name === "dub") lib.source = { kind: c.name, name: c.args[0] };
        else if (c.name === "github") lib.github = c.args[0];
        else if (c.name === "collections") lib.collections = c.args;
        else if (c.name === "tags") lib.tags = c.args;
        else if (c.name === "featured") lib.featured = c.args[0] === true;
        else throw new Error(`${lib.id}: unknown field ${c.name}`);
      }
      if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(lib.id)) throw new Error(`bad id ${lib.id}`);
      if (!lib.source && !lib.github) throw new Error(`${lib.id}: needs a registry or github source`);
      libraries.push(lib);
    } else throw new Error(`unknown node ${n.name}`);
  }
  const ecoIds = new Set(ecosystems.map((e) => e.id));
  const colIds = new Set(collections.map((c) => c.id));
  const seen = new Set();
  for (const l of libraries) {
    if (seen.has(l.id)) throw new Error(`duplicate id ${l.id}`);
    seen.add(l.id);
    if (!ecoIds.has(l.ecosystem)) throw new Error(`${l.id}: unknown ecosystem ${l.ecosystem}`);
    for (const c of l.collections) if (!colIds.has(c)) throw new Error(`${l.id}: unknown collection ${c}`);
  }
  return { ecosystems, collections, libraries };
}

// ---------- fetch helpers ----------
let ghToken = process.env.GITHUB_TOKEN;
if (!ghToken && !offline) {
  try {
    ghToken = execFileSync("gh", ["auth", "token"], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    ghToken = undefined;
  }
}
const UA = { "User-Agent": "packagehub-library-store-seed (+https://github.com/dev-centr/packagehub)" };

async function getJson(url, headers = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { ...UA, ...headers } });
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if (attempt >= 3) throw new Error(`${res.status} for ${url}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}
const gh = (path) =>
  getJson(`https://api.github.com/${path}`, {
    Accept: "application/vnd.github+json",
    ...(ghToken ? { Authorization: `Bearer ${ghToken}` } : {}),
  });

function semverKey(v) {
  const m = /^v?(\d+)\.(\d+)(?:\.(\d+))?/.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)] : [-1, -1, -1];
}
function cmpDesc(a, b) {
  const x = semverKey(a), y = semverKey(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i];
  return 0;
}
const stable = (v) => /^v?\d+\.\d+(\.\d+)?$/.test(v);
function githubFrom(url) {
  const m = /github\.com[/:]([^/]+)\/([^/#?]+?)(?:\.git)?(?:[/#?].*)?$/.exec(url ?? "");
  return m ? `${m[1]}/${m[2]}` : undefined;
}
function cleanLicense(v) {
  if (!v) return "";
  if (typeof v === "object") v = v.type ?? v.spdx_id ?? "";
  v = String(v).trim();
  return ["NOASSERTION", "UNLICENSED", "SEE LICENSE IN LICENSE", "OTHER"].includes(v) ? "" : v;
}
const PUB_LICENSES = { mit: "MIT", "bsd-3-clause": "BSD-3-Clause", "bsd-2-clause": "BSD-2-Clause", "apache-2.0": "Apache-2.0", "mpl-2.0": "MPL-2.0", "lgpl-3.0": "LGPL-3.0", "gpl-3.0": "GPL-3.0", "bsl-1.0": "BSL-1.0", isc: "ISC", "ofl-1.1": "OFL-1.1" };
const isoDate = (d) => (d ? new Date(/Z|[+-]\d\d:?\d\d$/.test(d) ? d : d + "Z").toISOString() : "");

// ---------- per-source readers ----------
async function readNpm(name) {
  const enc = name.replace("/", "%2f");
  const latest = await getJson(`https://registry.npmjs.org/${enc}/latest`);
  if (!latest) throw new Error(`npm package ${name} not found`);
  const abbrev = await getJson(`https://registry.npmjs.org/${enc}`, { Accept: "application/vnd.npm.install-v1+json" });
  const search = await getJson(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(name)}&size=5`);
  const hit = (search?.objects ?? []).find((o) => o.package?.name === name && o.package?.version === latest.version);
  const published = hit?.package?.date ? isoDate(hit.package.date) : "";
  const versions = Object.keys(abbrev?.versions ?? {})
    .filter(stable)
    .sort(cmpDesc)
    .slice(0, MAX_VERSIONS)
    .map((v) => ({ version: v, download: abbrev.versions[v].dist?.tarball }));
  if (!versions.find((v) => v.version === latest.version)) versions.unshift({ version: latest.version, download: latest.dist?.tarball });
  const repo = typeof latest.repository === "string" ? latest.repository : latest.repository?.url;
  return {
    registry: { registry: "npm", name, url: `https://www.npmjs.com/package/${name}` },
    summary: latest.description ?? "",
    license: cleanLicense(latest.license),
    homepage: latest.homepage ?? "",
    github: githubFrom(repo),
    latestVersion: latest.version,
    latestPublishedAt: published,
    versions: versions.map((v) => (v.version === latest.version && published ? { ...v, publishedAt: published } : v)),
    download: { url: latest.dist?.tarball, kind: "registry-tarball", label: `Download ${latest.version} (.tgz)` },
    install: [
      { manager: "npm", command: `npm install ${name}` },
      { manager: "pnpm", command: `pnpm add ${name}` },
      { manager: "yarn", command: `yarn add ${name}` },
      { manager: "bun", command: `bun add ${name}` },
    ],
    source: "npm",
  };
}

async function readPub(name) {
  const pkg = await getJson(`https://pub.dev/api/packages/${name}`);
  if (!pkg) throw new Error(`pub package ${name} not found`);
  const score = await getJson(`https://pub.dev/api/packages/${name}/score`);
  // pub.dev lists one license: tag per license it finds in the package (e.g. MIT code plus OFL fonts).
  const lics = (score?.tags ?? [])
    .filter((t) => t.startsWith("license:") && !["license:fsf-libre", "license:osi-approved", "license:unknown"].includes(t))
    .map((t) => t.slice("license:".length))
    .map((l) => PUB_LICENSES[l] ?? l.toUpperCase());
  const spec = pkg.latest.pubspec;
  const versions = (pkg.versions ?? [])
    .filter((v) => stable(v.version))
    .sort((a, b) => cmpDesc(a.version, b.version))
    .slice(0, MAX_VERSIONS)
    .map((v) => ({ version: v.version, publishedAt: isoDate(v.published), download: v.archive_url }));
  return {
    registry: { registry: "pub.dev", name, url: `https://pub.dev/packages/${name}` },
    summary: spec.description ?? "",
    license: lics.join(" AND "),
    homepage: spec.homepage ?? "",
    github: githubFrom(spec.repository) ?? githubFrom(spec.homepage),
    latestVersion: pkg.latest.version,
    latestPublishedAt: isoDate(pkg.latest.published),
    versions,
    download: { url: pkg.latest.archive_url, kind: "registry-archive", label: `Download ${pkg.latest.version} (.tar.gz)` },
    install: [
      { manager: "flutter", command: `flutter pub add ${name}` },
      { manager: "pubspec.yaml", command: `dependencies:\n  ${name}: ^${pkg.latest.version}` },
    ],
    source: "pub.dev",
  };
}

async function readDub(name) {
  const info = await getJson(`https://code.dlang.org/api/packages/${name}/info`);
  if (!info) throw new Error(`DUB package ${name} not found`);
  const all = (info.versions ?? []).filter((v) => stable(v.version)).sort((a, b) => cmpDesc(a.version, b.version));
  const top = all[0];
  if (!top) throw new Error(`DUB package ${name} has no release versions`);
  const desc = top.info ?? top;
  const repo = info.repository ?? {};
  const github = repo.kind === "github" && repo.owner && repo.project ? `${repo.owner}/${repo.project}` : undefined;
  const zip = (v) => `https://code.dlang.org/packages/${name}/${v}.zip`;
  return {
    registry: { registry: "DUB", name, url: `https://code.dlang.org/packages/${name}` },
    summary: desc.description ?? "",
    license: cleanLicense(desc.license),
    homepage: desc.homepage ?? "",
    github,
    latestVersion: top.version,
    latestPublishedAt: isoDate(top.date),
    versions: all.slice(0, MAX_VERSIONS).map((v) => ({ version: v.version, publishedAt: isoDate(v.date) || undefined, download: zip(v.version) })),
    download: { url: zip(top.version), kind: "registry-archive", label: `Download ${top.version} (.zip)` },
    install: [
      { manager: "dub", command: `dub add ${name}` },
      { manager: "dub.sdl", command: `dependency "${name}" version="~>${top.version}"` },
      { manager: "dub.json", command: `"dependencies": { "${name}": "~>${top.version}" }` },
    ],
    source: "DUB",
  };
}

async function readGithubRepo(full) {
  const repo = await gh(`repos/${full}`);
  if (!repo) throw new Error(`GitHub repo ${full} not found`);
  return {
    full: repo.full_name,
    url: repo.html_url,
    description: repo.description ?? "",
    license: cleanLicense(repo.license?.spdx_id),
    homepage: repo.homepage ?? "",
    archived: repo.archived,
  };
}

/** Versions straight from GitHub, for libraries with no registry (Qt/QML). */
async function readGithubReleases(full) {
  const releases = ((await gh(`repos/${full}/releases?per_page=30`)) ?? []).filter((r) => !r.draft && !r.prerelease && stable(r.tag_name));
  let tags;
  if (releases.length) {
    tags = releases.map((r) => ({ tag: r.tag_name, publishedAt: r.published_at }));
  } else {
    const raw = ((await gh(`repos/${full}/tags?per_page=50`)) ?? []).filter((t) => stable(t.name));
    tags = raw.map((t) => ({ tag: t.name, sha: t.commit?.sha }));
  }
  tags.sort((a, b) => cmpDesc(a.tag, b.tag));
  tags = tags.slice(0, MAX_VERSIONS);
  if (tags[0] && !tags[0].publishedAt && tags[0].sha) {
    const c = await gh(`repos/${full}/commits/${tags[0].sha}`);
    tags[0].publishedAt = c?.commit?.committer?.date;
  }
  return tags.map((t) => ({
    tag: t.tag,
    version: t.tag.replace(/^v/, ""),
    publishedAt: t.publishedAt ? isoDate(t.publishedAt) : undefined,
    download: `https://github.com/${full}/archive/refs/tags/${encodeURIComponent(t.tag)}.zip`,
  }));
}

async function readLibrary(lib) {
  const fetchedAt = new Date().toISOString();
  const sources = [];
  let reg;
  if (lib.source?.kind === "npm") reg = await readNpm(lib.source.name);
  else if (lib.source?.kind === "pub") reg = await readPub(lib.source.name);
  else if (lib.source?.kind === "dub") reg = await readDub(lib.source.name);
  if (reg) sources.push(reg.source);
  const ghFull = lib.github ?? reg?.github;
  const repo = ghFull ? await readGithubRepo(ghFull) : undefined;
  if (repo) sources.push("GitHub");

  let versions = reg?.versions ?? [];
  let latestVersion = reg?.latestVersion ?? "";
  let latestPublishedAt = reg?.latestPublishedAt ?? "";
  let download = reg?.download ?? null;
  let install = reg?.install ?? [];
  if (!reg && repo) {
    const tags = await readGithubReleases(repo.full);
    versions = tags.map(({ version, publishedAt, download }) => ({ version, publishedAt, download }));
    if (tags[0]) {
      latestVersion = tags[0].version;
      latestPublishedAt = tags[0].publishedAt ?? "";
      download = { url: tags[0].download, kind: "source-archive", label: `Download ${tags[0].tag} (.zip)` };
      install = [
        { manager: "git", command: `git clone --branch ${tags[0].tag} --depth 1 ${repo.url}.git` },
        { manager: "git submodule", command: `git submodule add ${repo.url}.git third_party/${repo.full.split("/")[1]}` },
      ];
    } else {
      download = { url: `${repo.url}/archive/HEAD.zip`, kind: "source-archive", label: "Download the default branch (.zip)" };
      install = [{ manager: "git", command: `git clone --depth 1 ${repo.url}.git` }];
    }
  }
  const summary = reg?.summary || repo?.description || "";
  return {
    id: lib.id,
    name: lib.name,
    ecosystem: lib.ecosystem,
    featured: lib.featured,
    collections: lib.collections,
    tags: lib.tags,
    summary,
    description: repo?.description && repo.description !== summary ? repo.description : "",
    // DUB's license field is free text ("BSL", "Boost"); GitHub's SPDX id is more precise when present.
    license: (reg?.source === "DUB" && repo?.license) || reg?.license || repo?.license || "",
    repo: repo?.url ?? "",
    homepage: reg?.homepage || repo?.homepage || "",
    registries: reg ? [reg.registry] : [],
    latestVersion,
    latestPublishedAt,
    download,
    versions,
    install,
    facts: { sources, fetchedAt, archived: repo?.archived ?? false },
  };
}

// ---------- SQL ----------
const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
function contentHash(lib) {
  const { facts, ...rest } = lib;
  return createHash("sha256").update(JSON.stringify(rest)).digest("hex").slice(0, 32);
}

function buildSql(catalog) {
  const revision = String(Math.floor(Date.parse(catalog.generatedAt) / 1000));
  const now = catalog.generatedAt;
  const lines = ["-- Generated by scripts/seed.mjs. Do not edit; edit seed/libraries.kdl and run the script."];
  for (const e of catalog.ecosystems)
    lines.push(`INSERT OR REPLACE INTO ecosystems (id, name, summary, sort) VALUES (${q(e.id)}, ${q(e.name)}, ${q(e.summary)}, ${q(e.sort)});`);
  lines.push(`DELETE FROM ecosystems WHERE id NOT IN (${catalog.ecosystems.map((e) => q(e.id)).join(", ")});`);
  for (const c of catalog.collections)
    lines.push(`INSERT OR REPLACE INTO collections (id, ecosystem, name, summary, sort) VALUES (${q(c.id)}, ${q(c.ecosystem)}, ${q(c.name)}, ${q(c.summary)}, ${q(c.sort)});`);
  lines.push(`DELETE FROM collections WHERE id NOT IN (${catalog.collections.map((c) => q(c.id)).join(", ")});`);
  const cols = [
    "id", "name", "summary", "description", "ecosystem", "kind", "featured", "license", "repo", "homepage", "icon",
    "latest_version", "latest_published_at", "download_json", "registries_json", "collections_json", "tags_json",
    "install_json", "versions_json", "facts_json", "search_text", "content_hash", "source", "revision", "updated_at",
  ];
  const updates = cols
    .filter((c) => !["id", "revision", "updated_at"].includes(c))
    .map((c) => `${c} = excluded.${c}`)
    .join(", ");
  for (const l of catalog.libraries) {
    const search = [l.id, l.name, l.summary, l.description, l.ecosystem, ...l.tags, ...l.collections, ...l.registries.map((r) => r.name)]
      .join(" ")
      .toLowerCase();
    const values = [
      l.id, l.name, l.summary, l.description, l.ecosystem, "component", l.featured ? 1 : 0, l.license, l.repo, l.homepage, "",
      l.latestVersion, l.latestPublishedAt, JSON.stringify(l.download), JSON.stringify(l.registries), JSON.stringify(l.collections),
      JSON.stringify(l.tags), JSON.stringify(l.install), JSON.stringify(l.versions), JSON.stringify(l.facts), search, contentHash(l),
      "seed", revision, now,
    ];
    lines.push(
      `INSERT INTO libraries (${cols.join(", ")}) VALUES (${values.map(q).join(", ")}) ON CONFLICT(id) DO UPDATE SET ` +
        `revision = CASE WHEN libraries.content_hash = excluded.content_hash THEN libraries.revision ELSE excluded.revision END, ` +
        `updated_at = CASE WHEN libraries.content_hash = excluded.content_hash THEN libraries.updated_at ELSE excluded.updated_at END, ` +
        `${updates};`,
    );
  }
  const ids = catalog.libraries.map((l) => q(l.id)).join(", ");
  lines.push(`INSERT OR REPLACE INTO removed (id, revision) SELECT id, ${q(revision)} FROM libraries WHERE source = 'seed' AND id NOT IN (${ids});`);
  lines.push(`DELETE FROM libraries WHERE source = 'seed' AND id NOT IN (${ids});`);
  lines.push(`DELETE FROM removed WHERE id IN (${ids});`);
  lines.push(
    `INSERT OR REPLACE INTO meta (key, value) SELECT 'revision', CAST(COALESCE(MAX(r), 0) AS TEXT) FROM (SELECT CAST(revision AS INTEGER) AS r FROM libraries UNION ALL SELECT CAST(revision AS INTEGER) FROM removed);`,
  );
  return lines.join("\n") + "\n";
}

// ---------- main ----------
const catalogPath = join(seedDir, "catalog.json");
let catalog;
if (offline) {
  if (!existsSync(catalogPath)) throw new Error("seed/catalog.json is missing; run without --offline first");
  catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
} else {
  const cur = readCuration();
  const previous = existsSync(catalogPath) ? JSON.parse(readFileSync(catalogPath, "utf8")) : { libraries: [] };
  const libraries = [];
  const failed = [];
  for (const lib of cur.libraries) {
    try {
      const l = await readLibrary(lib);
      libraries.push(l);
      console.log(`ok    ${lib.id.padEnd(26)} ${l.latestVersion.padEnd(10)} ${(l.license || "-").padEnd(18)} ${l.facts.sources.join("+")}`);
    } catch (err) {
      const old = previous.libraries.find((p) => p.id === lib.id);
      if (!old) throw new Error(`${lib.id}: ${err.message} (and no earlier facts to keep)`);
      failed.push(lib.id);
      libraries.push(old);
      console.warn(`kept  ${lib.id}: ${err.message}; reusing facts from ${old.facts.fetchedAt}`);
    }
  }
  catalog = { generatedAt: new Date().toISOString(), site: SITE_URL, ecosystems: cur.ecosystems, collections: cur.collections, libraries };
  writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
  console.log(`\n${libraries.length} libraries (${failed.length} kept from the last run) -> seed/catalog.json`);
}

mkdirSync(outDir, { recursive: true });
const sqlPath = join(outDir, "seed.sql");
writeFileSync(sqlPath, buildSql(catalog));
console.log(`SQL -> ${sqlPath}`);

if (applyTarget) {
  execFileSync("npx", ["wrangler", "d1", "execute", DB_NAME, `--${applyTarget}`, "--file", sqlPath, "--yes"], {
    cwd: appDir,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

import { libtoolboxLink, packagehubLink } from "./deeplink";
import type { Collection, Ecosystem, LibraryCard, LibraryDetails, ReadmeFormat, ReadmeVariantContent, ReadmeVariantMeta } from "./model";

type Row = Record<string, unknown>;

function json<T>(v: unknown, fallback: T): T {
  if (typeof v !== "string" || v === "") return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

const CARD_COLUMNS =
  "id, name, summary, ecosystem, collections_json, tags_json, icon, registries_json, latest_version, license, featured";

export function toCard(r: Row): LibraryCard {
  return {
    id: String(r.id),
    name: String(r.name),
    summary: String(r.summary ?? ""),
    ecosystem: String(r.ecosystem),
    collections: json<string[]>(r.collections_json, []),
    tags: json<string[]>(r.tags_json, []),
    icon: String(r.icon ?? ""),
    registries: json(r.registries_json, []),
    latestVersion: String(r.latest_version ?? ""),
    license: String(r.license ?? ""),
    featured: Number(r.featured ?? 0) === 1,
  };
}

export function toDetails(r: Row, siteUrl: string): LibraryDetails {
  const card = toCard(r);
  return {
    ...card,
    description: String(r.description ?? ""),
    repo: String(r.repo ?? ""),
    homepage: String(r.homepage ?? ""),
    packagehubUrl: `${siteUrl}/libraries/${card.id}`,
    screenshots: json(r.screenshots_json, []),
    demos: json(r.demos_json, []),
    examples: json(r.examples_json, []),
    related: json(r.related_json, []),
    demoRun: json(r.demo_run_json, null),
    kind: String(r.kind ?? "component"),
    latestPublishedAt: String(r.latest_published_at ?? ""),
    download: json(r.download_json, null),
    versions: json(r.versions_json, []),
    install: json(r.install_json, []),
    deepLinks: { libtoolbox: libtoolboxLink(card.ecosystem, card.id), packagehub: packagehubLink(card.ecosystem, card.id) },
    readmes: json<ReadmeVariantMeta[]>(r.readmes_json, []),
    facts: json(r.facts_json, {}),
    revision: String(r.revision),
    updatedAt: String(r.updated_at),
  };
}

export async function catalogRevision(db: D1Database): Promise<string> {
  const row = await db.prepare("SELECT value FROM meta WHERE key = 'revision'").first<{ value: string }>();
  return row?.value ?? "0";
}

export async function listEcosystems(db: D1Database): Promise<Ecosystem[]> {
  const { results } = await db
    .prepare(
      `SELECT e.id, e.name, e.summary, (SELECT COUNT(*) FROM libraries l WHERE l.ecosystem = e.id) AS libraries
       FROM ecosystems e ORDER BY e.sort, e.name`,
    )
    .all<Row>();
  return results.map((r) => ({ id: String(r.id), name: String(r.name), summary: String(r.summary), libraries: Number(r.libraries) }));
}

export async function listCollections(db: D1Database, ecosystem?: string): Promise<Collection[]> {
  const where = ecosystem ? "WHERE c.ecosystem = ?1" : "";
  const stmt = db.prepare(
    `SELECT c.id, c.ecosystem, c.name, c.summary,
       (SELECT COUNT(*) FROM libraries l, json_each(l.collections_json) j WHERE j.value = c.id) AS libraries
     FROM collections c ${where} ORDER BY c.sort, c.name`,
  );
  const { results } = await (ecosystem ? stmt.bind(ecosystem) : stmt).all<Row>();
  return results.map((r) => ({
    id: String(r.id),
    ecosystem: String(r.ecosystem),
    name: String(r.name),
    summary: String(r.summary),
    libraries: Number(r.libraries),
  }));
}

export async function listTags(db: D1Database, ecosystem?: string): Promise<{ tag: string; libraries: number }[]> {
  const where = ecosystem ? "WHERE l.ecosystem = ?1" : "";
  const stmt = db.prepare(
    `SELECT j.value AS tag, COUNT(*) AS libraries FROM libraries l, json_each(l.tags_json) j ${where}
     GROUP BY j.value ORDER BY libraries DESC, tag ASC`,
  );
  const { results } = await (ecosystem ? stmt.bind(ecosystem) : stmt).all<Row>();
  return results.map((r) => ({ tag: String(r.tag), libraries: Number(r.libraries) }));
}

export interface LibraryQuery {
  ecosystem?: string;
  collection?: string;
  tag?: string;
  q?: string;
  offset: number;
  limit: number;
}

export async function searchLibraries(db: D1Database, query: LibraryQuery): Promise<{ items: LibraryCard[]; total: number }> {
  const where: string[] = [];
  const args: unknown[] = [];
  const arg = (v: unknown) => {
    args.push(v);
    return `?${args.length}`;
  };
  if (query.ecosystem) where.push(`ecosystem = ${arg(query.ecosystem)}`);
  if (query.collection)
    where.push(`EXISTS (SELECT 1 FROM json_each(collections_json) WHERE value = ${arg(query.collection)})`);
  if (query.tag) where.push(`EXISTS (SELECT 1 FROM json_each(tags_json) WHERE value = ${arg(query.tag)})`);
  if (query.q) {
    for (const word of query.q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6)) {
      where.push(`instr(search_text, ${arg(word)}) > 0`);
    }
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const filterArgs = [...args];
  const total = await db
    .prepare(`SELECT COUNT(*) AS n FROM libraries ${clause}`)
    .bind(...filterArgs)
    .first<{ n: number }>();
  const { results } = await db
    .prepare(
      `SELECT ${CARD_COLUMNS} FROM libraries ${clause} ORDER BY featured DESC, lower(name) ASC LIMIT ${arg(query.limit)} OFFSET ${arg(query.offset)}`,
    )
    .bind(...args)
    .all<Row>();
  return { items: results.map(toCard), total: Number(total?.n ?? 0) };
}

export async function getLibrary(db: D1Database, id: string, siteUrl: string): Promise<LibraryDetails | null> {
  const row = await db.prepare("SELECT * FROM libraries WHERE id = ?1").bind(id).first<Row>();
  return row ? toDetails(row, siteUrl) : null;
}

export async function allLibraries(db: D1Database, siteUrl: string): Promise<LibraryDetails[]> {
  const { results } = await db.prepare("SELECT * FROM libraries ORDER BY featured DESC, lower(name) ASC").all<Row>();
  return results.map((r) => toDetails(r, siteUrl));
}

export async function changesSince(db: D1Database, since: string): Promise<{ changed: string[]; removed: string[] }> {
  const changed = await db
    .prepare("SELECT id FROM libraries WHERE CAST(revision AS INTEGER) > CAST(?1 AS INTEGER) ORDER BY id")
    .bind(since)
    .all<{ id: string }>();
  const removed = await db
    .prepare("SELECT id FROM removed WHERE CAST(revision AS INTEGER) > CAST(?1 AS INTEGER) ORDER BY id")
    .bind(since)
    .all<{ id: string }>();
  return { changed: changed.results.map((r) => r.id), removed: removed.results.map((r) => r.id) };
}

function toReadmeMeta(r: Row): ReadmeVariantMeta {
  return {
    locale: String(r.locale ?? ""),
    declaredLocale: String(r.declared_locale ?? ""),
    isDefault: Number(r.is_default ?? 0) === 1,
    path: String(r.path),
    format: String(r.format) as ReadmeFormat,
    displayName: String(r.display_name ?? ""),
    rtl: Number(r.rtl ?? 0) === 1,
    sourceUrl: String(r.source_url ?? ""),
  };
}

export async function listLibraryReadmes(db: D1Database, libraryId: string): Promise<ReadmeVariantMeta[]> {
  const { results } = await db
    .prepare(
      `SELECT locale, declared_locale, is_default, path, format, display_name, rtl, source_url
       FROM library_readmes WHERE library_id = ?1 ORDER BY is_default DESC, lower(locale) ASC`,
    )
    .bind(libraryId)
    .all<Row>();
  return results.map(toReadmeMeta);
}

export async function getLibraryReadme(db: D1Database, libraryId: string, path: string): Promise<ReadmeVariantContent | null> {
  const row = await db
    .prepare(
      `SELECT locale, declared_locale, is_default, path, format, display_name, rtl, source_url, content, updated_at
       FROM library_readmes WHERE library_id = ?1 AND path = ?2`,
    )
    .bind(libraryId, path)
    .first<Row>();
  if (!row) return null;
  return {
    ...toReadmeMeta(row),
    content: String(row.content ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

export interface IconCoverageRow {
  id: string;
  name: string;
  ecosystem: string;
  repo: string;
  icon: string;
}

export async function listIconCoverage(db: D1Database): Promise<IconCoverageRow[]> {
  const { results } = await db
    .prepare("SELECT id, name, ecosystem, repo, icon FROM libraries ORDER BY featured DESC, lower(name) ASC")
    .all<Row>();
  return results.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    ecosystem: String(r.ecosystem),
    repo: String(r.repo ?? ""),
    icon: String(r.icon ?? ""),
  }));
}

/** Return the subset of image hashes that exist in D1 `readme_images`. */
export async function listIndexedImageHashes(db: D1Database, hashes: string[]): Promise<Set<string>> {
  const unique = [...new Set(hashes.filter((h) => /^[0-9a-f]{24}$/.test(h)))];
  if (!unique.length) return new Set();
  const found = new Set<string>();
  // Query in chunks well under SQLite's bound-parameter limit.
  const CHUNK = 80;
  for (let i = 0; i < unique.length; i += CHUNK) {
    const slice = unique.slice(i, i + CHUNK);
    const placeholders = slice.map((_, idx) => `?${idx + 1}`).join(", ");
    const { results } = await db
      .prepare(`SELECT hash FROM readme_images WHERE hash IN (${placeholders})`)
      .bind(...slice)
      .all<{ hash: string }>();
    for (const r of results) found.add(String(r.hash));
  }
  return found;
}

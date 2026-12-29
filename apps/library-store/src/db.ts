import { libtoolboxLink, packagehubLink } from "./deeplink";
import type {
  CardPreview,
  CardPreviewMode,
  Collection,
  Ecosystem,
  LibraryCard,
  LibraryDetails,
  PublisherIconKind,
  PublisherRecord,
  PublisherSummary,
  RatingScope,
  ReadmeFormat,
  ReadmeVariantContent,
  ReadmeVariantMeta,
} from "./model";
import { isVisualKind, normalizeRating } from "./ratings";

type Row = Record<string, unknown>;

function json<T>(v: unknown, fallback: T): T {
  if (typeof v !== "string" || v === "") return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

const CARD_SELECT = `l.id, l.name, l.summary, l.ecosystem, l.kind, l.collections_json, l.tags_json,
  l.icon, l.card_thumb_json, l.screenshots_json, l.rating_overall, l.rating_json, l.publisher_id,
  l.registries_json, l.latest_version, l.license, l.featured,
  p.name AS pub_name, p.url AS pub_url, p.icon_source_kind AS pub_icon_kind,
  p.icon_source_url AS pub_icon_source_url, p.icon_resolved_url AS pub_icon_resolved_url`;

const CARD_FROM = "FROM libraries l LEFT JOIN publishers p ON p.id = l.publisher_id";

function buildPublisher(r: Row): PublisherSummary | null {
  const id = String(r.publisher_id ?? "").trim();
  if (!id) return null;
  const kind = String(r.pub_icon_kind ?? "") as PublisherIconKind;
  const sourceUrl = String(r.pub_icon_source_url ?? "");
  const resolvedUrl = String(r.pub_icon_resolved_url ?? "");
  const hasIcon = Boolean(sourceUrl || resolvedUrl);
  return {
    id,
    name: String(r.pub_name ?? id),
    url: String(r.pub_url ?? ""),
    iconUrl: hasIcon ? `/media/org-icon/${encodeURIComponent(id)}` : "",
    iconSourceKind: kind,
    iconSourceUrl: sourceUrl,
    identityVerified: kind === "identity" && Boolean(sourceUrl),
  };
}

const PREVIEW_TIERS = [264, 320, 400, 520, 640, 960];

function parsePreviewMode(raw: unknown, fallbackAlt: string): CardPreviewMode | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<CardPreviewMode>;
  if (typeof obj.url !== "string" || !obj.url) return null;
  const variants = Array.isArray(obj.variants)
    ? obj.variants
        .filter((v): v is { url: string; width: number; height: number } =>
          Boolean(v && typeof v.url === "string" && v.url && Number(v.width) > 0 && Number(v.height) > 0),
        )
        .map((v) => ({ url: String(v.url), width: Number(v.width), height: Number(v.height) }))
    : undefined;
  return {
    url: obj.url,
    width: Number(obj.width) || 640,
    height: Number(obj.height) || 400,
    alt: String(obj.alt ?? fallbackAlt),
    ...(variants && variants.length > 0 ? { variants } : {}),
  };
}

function buildPreview(r: Row): CardPreview | null {
  const defaultAlt = `${String(r.name ?? "")} screenshot preview`;
  const raw = json<Partial<CardPreview> | null>(r.card_thumb_json, null);
  const primary = parsePreviewMode(raw, defaultAlt);
  if (primary) {
    const dark = parsePreviewMode(raw?.dark, `${String(r.name ?? "")} dark screenshot preview`);
    return {
      ...primary,
      ...(dark ? { dark } : {}),
    };
  }
  const kind = String(r.kind ?? "component");
  if (!isVisualKind(kind)) return null;
  const shots = json<{ url?: string; width?: number; height?: number; alt?: string; label?: string; mode?: string }[]>(r.screenshots_json, []);
  const first =
    shots.find((s) => s && typeof s.url === "string" && s.url && s.mode === "light") ??
    shots.find((s) => s && typeof s.url === "string" && s.url && s.mode !== "dark") ??
    shots.find((s) => s && typeof s.url === "string" && s.url);
  if (!first?.url) return null;
  const srcW = Number(first.width) || 640;
  const srcH = Number(first.height) || 400;
  const encodedId = encodeURIComponent(String(r.id));
  const tierWidths = PREVIEW_TIERS.filter((w) => w <= srcW);
  const variants = tierWidths.map((w) => ({
    url: w === 640 ? `/media/preview/${encodedId}` : `/media/preview/${encodedId}?w=${w}`,
    width: w,
    height: Math.max(1, Math.round((w * srcH) / srcW)),
  }));
  const darkShot = shots.find((s) => s && typeof s.url === "string" && s.url.startsWith("/") && s.mode === "dark" && s !== first);
  const dark: CardPreviewMode | undefined = darkShot?.url
    ? {
        url: darkShot.url,
        width: Number(darkShot.width) || 640,
        height: Number(darkShot.height) || 400,
        alt: String(darkShot.alt ?? darkShot.label ?? `${String(r.name ?? "")} dark screenshot preview`),
      }
    : undefined;
  return {
    url: `/media/preview/${encodedId}`,
    width: srcW,
    height: srcH,
    alt: String(first.alt ?? first.label ?? defaultAlt),
    ...(variants.length > 0 ? { variants } : {}),
    ...(dark ? { dark } : {}),
  };
}

export function toCard(r: Row): LibraryCard {
  const ratingRaw = json<Record<string, unknown> | null>(r.rating_json, null);
  const kind = String(r.kind ?? "component");
  const rating = normalizeRating(
    ratingRaw ? { kind, ...ratingRaw } : Number(r.rating_overall) > 0 ? { overall: Number(r.rating_overall), kind } : null,
  );
  return {
    id: String(r.id),
    name: String(r.name),
    summary: String(r.summary ?? ""),
    ecosystem: String(r.ecosystem),
    kind,
    collections: json<string[]>(r.collections_json, []),
    tags: json<string[]>(r.tags_json, []),
    icon: String(r.icon ?? ""),
    preview: buildPreview(r),
    rating,
    publisher: buildPublisher(r),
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

export async function listPublishers(db: D1Database): Promise<PublisherRecord[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.name, p.url, p.icon_source_kind, p.icon_source_url, p.icon_resolved_url,
         (SELECT COUNT(*) FROM libraries l WHERE l.publisher_id = p.id) AS libraries
       FROM publishers p
       ORDER BY (CASE p.icon_source_kind WHEN 'identity' THEN 0 WHEN 'url' THEN 1 ELSE 2 END), libraries DESC, lower(p.name) ASC`,
    )
    .all<Row>();
  return results.map((r) => {
    const id = String(r.id);
    const kind = String(r.icon_source_kind ?? "") as PublisherIconKind;
    const sourceUrl = String(r.icon_source_url ?? "");
    const resolvedUrl = String(r.icon_resolved_url ?? "");
    return {
      id,
      name: String(r.name ?? id),
      url: String(r.url ?? ""),
      iconUrl: sourceUrl || resolvedUrl ? `/media/org-icon/${encodeURIComponent(id)}` : "",
      iconSourceKind: kind,
      iconSourceUrl: sourceUrl,
      iconResolvedUrl: resolvedUrl,
      identityVerified: kind === "identity" && Boolean(sourceUrl),
      libraries: Number(r.libraries ?? 0),
    };
  });
}

export type SortMode = "featured" | "rating" | "architecture" | "rising" | "solid" | "recent" | "name";

const ORDER_BY_MAP: Record<SortMode, string> = {
  featured: "l.featured DESC, l.rating_overall DESC, lower(l.name) ASC",
  rating: "l.rating_overall DESC, l.featured DESC, lower(l.name) ASC",
  architecture:
    "COALESCE(json_extract(l.rating_json, '$.scores.architecture'), json_extract(l.rating_json, '$.scores.modernity'), 0) DESC, l.rating_overall DESC, lower(l.name) ASC",
  rising:
    "(CASE WHEN json_extract(l.rating_json, '$.tier') = 'rising' THEN 1 ELSE 0 END) DESC, (COALESCE(json_extract(l.rating_json, '$.scores.architecture'), json_extract(l.rating_json, '$.scores.modernity'), 0) * 0.6 + COALESCE(json_extract(l.rating_json, '$.scores.maintenance'), 0) * 0.4) DESC, lower(l.name) ASC",
  solid:
    "(CASE WHEN json_extract(l.rating_json, '$.tier') = 'solid' THEN 1 ELSE 0 END) DESC, (COALESCE(json_extract(l.rating_json, '$.scores.architecture'), json_extract(l.rating_json, '$.scores.modernity'), 0) * 0.5 + l.rating_overall * 0.5) DESC, lower(l.name) ASC",
  recent: "l.latest_published_at DESC, lower(l.name) ASC",
  name: "lower(l.name) ASC",
};

export function normalizeSort(raw?: string | null): SortMode {
  if (raw === "rating" || raw === "architecture" || raw === "rising" || raw === "solid" || raw === "recent" || raw === "name") return raw;
  return "featured";
}

export function normalizeScope(raw?: string | null): RatingScope {
  return raw === "local" ? "local" : "global";
}

export interface LibraryQuery {
  ecosystem?: string;
  collection?: string;
  tag?: string;
  publisher?: string;
  kind?: string;
  sort?: SortMode;
  scope?: RatingScope;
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
  if (query.ecosystem) where.push(`l.ecosystem = ${arg(query.ecosystem)}`);
  if (query.collection)
    where.push(`EXISTS (SELECT 1 FROM json_each(l.collections_json) WHERE value = ${arg(query.collection)})`);
  if (query.tag) where.push(`EXISTS (SELECT 1 FROM json_each(l.tags_json) WHERE value = ${arg(query.tag)})`);
  if (query.publisher) where.push(`l.publisher_id = ${arg(query.publisher)}`);
  if (query.kind) where.push(`l.kind = ${arg(query.kind)}`);
  if (query.q) {
    for (const word of query.q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6)) {
      where.push(`instr(l.search_text, ${arg(word)}) > 0`);
    }
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const filterArgs = [...args];
  const total = await db
    .prepare(`SELECT COUNT(*) AS n FROM libraries l ${clause}`)
    .bind(...filterArgs)
    .first<{ n: number }>();
  const sort = normalizeSort(query.sort);
  const scope = normalizeScope(query.scope);
  const orderBy =
    scope === "local" && sort === "rating"
      ? "COALESCE(json_extract(l.rating_json, '$.intrinsic'), l.rating_overall) DESC, l.featured DESC, lower(l.name) ASC"
      : ORDER_BY_MAP[sort];
  const { results } = await db
    .prepare(`SELECT ${CARD_SELECT} ${CARD_FROM} ${clause} ORDER BY ${orderBy} LIMIT ${arg(query.limit)} OFFSET ${arg(query.offset)}`)
    .bind(...args)
    .all<Row>();
  return { items: results.map(toCard), total: Number(total?.n ?? 0) };
}

export async function getLibrary(db: D1Database, id: string, siteUrl: string): Promise<LibraryDetails | null> {
  const row = await db
    .prepare(
      `SELECT l.*, p.name AS pub_name, p.url AS pub_url, p.icon_source_kind AS pub_icon_kind,
         p.icon_source_url AS pub_icon_source_url, p.icon_resolved_url AS pub_icon_resolved_url
       FROM libraries l LEFT JOIN publishers p ON p.id = l.publisher_id
       WHERE l.id = ?1`,
    )
    .bind(id)
    .first<Row>();
  return row ? toDetails(row, siteUrl) : null;
}

export async function allLibraries(db: D1Database, siteUrl: string): Promise<LibraryDetails[]> {
  const { results } = await db
    .prepare(
      `SELECT l.*, p.name AS pub_name, p.url AS pub_url, p.icon_source_kind AS pub_icon_kind,
         p.icon_source_url AS pub_icon_source_url, p.icon_resolved_url AS pub_icon_resolved_url
       FROM libraries l LEFT JOIN publishers p ON p.id = l.publisher_id
       ORDER BY l.featured DESC, l.rating_overall DESC, lower(l.name) ASC`,
    )
    .all<Row>();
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

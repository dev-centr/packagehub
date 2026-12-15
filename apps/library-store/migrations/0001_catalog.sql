-- PackageHub Library Store catalog (D1, free tier).
-- One row per library. List fields are JSON arrays so a library reads back in one query.

CREATE TABLE IF NOT EXISTS ecosystems (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  ecosystem TEXT NOT NULL,
  name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS libraries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  ecosystem TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'component',
  featured INTEGER NOT NULL DEFAULT 0,
  license TEXT NOT NULL DEFAULT '',
  repo TEXT NOT NULL DEFAULT '',
  homepage TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '',
  latest_version TEXT NOT NULL DEFAULT '',
  latest_published_at TEXT NOT NULL DEFAULT '',
  -- {url, kind, label}: kind is registry-tarball, registry-archive or source-archive
  download_json TEXT NOT NULL DEFAULT 'null',
  registries_json TEXT NOT NULL DEFAULT '[]',
  collections_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  install_json TEXT NOT NULL DEFAULT '[]',
  versions_json TEXT NOT NULL DEFAULT '[]',
  screenshots_json TEXT NOT NULL DEFAULT '[]',
  demos_json TEXT NOT NULL DEFAULT '[]',
  examples_json TEXT NOT NULL DEFAULT '[]',
  related_json TEXT NOT NULL DEFAULT '[]',
  demo_run_json TEXT NOT NULL DEFAULT 'null',
  -- facts: where each fact came from and when it was read ({sources, fetchedAt})
  facts_json TEXT NOT NULL DEFAULT '{}',
  search_text TEXT NOT NULL DEFAULT '',
  content_hash TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'seed',
  revision TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS libraries_ecosystem ON libraries (ecosystem);
CREATE INDEX IF NOT EXISTS libraries_revision ON libraries (revision);

-- Ids removed from the catalog, so /changes can tell mirrors to drop them.
CREATE TABLE IF NOT EXISTS removed (
  id TEXT PRIMARY KEY,
  revision TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

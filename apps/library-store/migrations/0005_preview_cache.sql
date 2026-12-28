-- Cached downsized card preview thumbnails (both ingest-generated metadata and runtime D1-cached blobs).
CREATE TABLE IF NOT EXISTS preview_cache (
  library_id TEXT PRIMARY KEY,
  source_url TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  content_type TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  bytes BLOB,
  static_path TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

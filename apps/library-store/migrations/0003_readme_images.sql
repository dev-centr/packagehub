-- Indexed external image URLs extracted from catalog READMEs.
-- /media/img/:hash ONLY fetches URLs present in this table (SSRF-safe).

CREATE TABLE IF NOT EXISTS readme_images (
  hash TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

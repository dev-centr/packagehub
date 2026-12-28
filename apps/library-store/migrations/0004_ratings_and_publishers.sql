-- Add visual preview thumbnails, multi-axis star ratings, and publisher org icons (passive caching).

ALTER TABLE libraries ADD COLUMN card_thumb_json TEXT NOT NULL DEFAULT 'null';
ALTER TABLE libraries ADD COLUMN rating_overall REAL NOT NULL DEFAULT 0;
ALTER TABLE libraries ADD COLUMN rating_json TEXT NOT NULL DEFAULT 'null';
ALTER TABLE libraries ADD COLUMN publisher_id TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS libraries_rating ON libraries (rating_overall DESC);
CREATE INDEX IF NOT EXISTS libraries_publisher ON libraries (publisher_id);

CREATE TABLE IF NOT EXISTS publishers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  icon_source_kind TEXT NOT NULL DEFAULT '',
  icon_source_url TEXT NOT NULL DEFAULT '',
  icon_resolved_url TEXT NOT NULL DEFAULT '',
  identity_pin_json TEXT NOT NULL DEFAULT 'null',
  updated_at TEXT NOT NULL DEFAULT ''
);

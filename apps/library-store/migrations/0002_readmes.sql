-- Add localized README support (README.<locale>.<ext> standard).
-- Lightweight variant metadata lives on libraries.readmes_json so /snapshot stays small;
-- full markdown/asciidoc content lives in library_readmes and is loaded only on demand.

ALTER TABLE libraries ADD COLUMN readmes_json TEXT NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS library_readmes (
  library_id TEXT NOT NULL,
  locale TEXT NOT NULL,
  declared_locale TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  path TEXT NOT NULL,
  format TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  rtl INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (library_id, path)
);

CREATE INDEX IF NOT EXISTS library_readmes_lib ON library_readmes (library_id);

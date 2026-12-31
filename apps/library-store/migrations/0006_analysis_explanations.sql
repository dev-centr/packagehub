-- Cached Gemini-generated scoring explanations per library and axis.
CREATE TABLE IF NOT EXISTS analysis_explanations (
  library_id TEXT NOT NULL,
  axis_key TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  model TEXT NOT NULL,
  summary TEXT NOT NULL,
  strengths_json TEXT NOT NULL DEFAULT '[]',
  gaps_json TEXT NOT NULL DEFAULT '[]',
  criterion_notes_json TEXT NOT NULL DEFAULT '[]',
  recommendation TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  PRIMARY KEY (library_id, axis_key)
);

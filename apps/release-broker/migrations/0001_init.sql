-- Release subscription broker schema, version 1.
-- Timestamps are ISO 8601 UTC strings. Repository and publisher keys are lowercase.

CREATE TABLE installations (
  id INTEGER PRIMARY KEY,                       -- GitHub installation id
  account_login TEXT NOT NULL,
  account_type TEXT,                            -- User | Organization
  status TEXT NOT NULL DEFAULT 'active',        -- active | suspended | not-allowed
  token_status TEXT NOT NULL DEFAULT 'unknown', -- ok | error | unknown (never the token itself)
  token_checked_at TEXT,
  token_expires_at TEXT,
  token_error TEXT,
  note TEXT,                                    -- e.g. a limit that applies to this installation
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE repositories (
  full_name TEXT PRIMARY KEY,                   -- lowercase owner/repo
  display_name TEXT NOT NULL,                   -- original case
  installation_id INTEGER NOT NULL,
  default_branch TEXT,
  private INTEGER NOT NULL DEFAULT 0,
  topics TEXT NOT NULL DEFAULT '[]',            -- JSON array
  subscriptions_status TEXT NOT NULL DEFAULT 'unknown', -- ok | missing | error | unknown
  subscriptions_error TEXT,                     -- parse error or warnings
  indexed_at TEXT,
  needs_index INTEGER NOT NULL DEFAULT 1        -- 0 current, 1 reread subscriptions.kdl, 2 also refresh metadata
);
CREATE INDEX repositories_installation ON repositories(installation_id);

CREATE TABLE subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subscriber TEXT NOT NULL,                     -- repositories.full_name
  publisher TEXT NOT NULL,                       -- owner/repo | */repo (topic) | npm:name | dub:name
  publisher_name TEXT NOT NULL,
  source TEXT NOT NULL,                         -- github | npm | dub
  origin TEXT NOT NULL,                         -- kdl | topic
  events TEXT NOT NULL DEFAULT '[]',
  line TEXT,
  rolling INTEGER,
  prerelease INTEGER NOT NULL DEFAULT 0,
  dispatch INTEGER NOT NULL DEFAULT 0,
  event_type TEXT,
  poll_schedule TEXT,
  poll_source TEXT,
  refresh TEXT,
  frozen_lockfile INTEGER,
  indexed_at TEXT NOT NULL
);
CREATE INDEX subscriptions_publisher ON subscriptions(publisher);
CREATE INDEX subscriptions_subscriber ON subscriptions(subscriber);

CREATE TABLE publishers (
  key TEXT PRIMARY KEY,                         -- owner/repo | npm:name | dub:name
  source TEXT NOT NULL,
  name TEXT NOT NULL,
  installation_id INTEGER,                      -- set when the publisher repo has the App (webhook path)
  private INTEGER NOT NULL DEFAULT 0,
  last_version TEXT,
  last_tag TEXT,
  last_release_at TEXT,
  last_polled_at TEXT,
  poll_status TEXT,                             -- ok | baseline | not-found | error
  poll_error TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE releases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  publisher TEXT NOT NULL,
  source TEXT NOT NULL,
  tag TEXT NOT NULL,
  version TEXT,
  url TEXT,
  released_at TEXT,
  prerelease INTEGER NOT NULL DEFAULT 0,
  note TEXT,                                    -- why some or all subscribers were not planned (limits)
  received_at TEXT NOT NULL,
  UNIQUE (publisher, tag)
);

CREATE TABLE deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  release_id INTEGER NOT NULL,
  subscriber TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',       -- pending | sending | retrying | delivered | failed
  attempts INTEGER NOT NULL DEFAULT 0,
  last_status INTEGER,                          -- last HTTP status from GitHub
  last_error TEXT,
  next_attempt_at TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (release_id, subscriber, event_type)
);
CREATE INDEX deliveries_due ON deliveries(status, next_attempt_at);
CREATE INDEX deliveries_subscriber ON deliveries(subscriber);

CREATE TABLE webhook_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  delivery_guid TEXT,                           -- X-GitHub-Delivery
  event TEXT NOT NULL,
  action TEXT,
  repository TEXT,
  summary TEXT,
  received_at TEXT NOT NULL
);
CREATE INDEX webhook_log_received ON webhook_log(received_at);

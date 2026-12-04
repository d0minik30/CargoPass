/**
 * db/schema.ts
 *
 * What: the SQL that creates every table (run at each start; it only creates
 *       what is missing).
 * Why:  one readable place that shows exactly what is stored.
 *
 * `items` is the generic example entity of this template. On theme day it
 * gets renamed to the real domain entity, and the fields that matter most
 * move out of the `data` JSON into real columns.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,                       -- argon2id hash, never the password
  role          TEXT NOT NULL CHECK (role IN ('user', 'admin')),
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  token_hash  TEXT NOT NULL,                         -- SHA-256 of the secret, never the token
  family_id   TEXT NOT NULL,                         -- all tokens from one login share a family
  expires_at  TEXT NOT NULL,
  revoked     INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0, 1)),
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON refresh_tokens(family_id);

CREATE TABLE IF NOT EXISTS items (
  id                TEXT PRIMARY KEY,
  owner_id          TEXT NOT NULL REFERENCES users(id),
  title             TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'open',
  data              TEXT NOT NULL DEFAULT '{}',      -- JSON object for theme-specific fields
  client_request_id TEXT,                            -- lets the phone retry safely (no duplicates)
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  UNIQUE (owner_id, client_request_id)
);
CREATE INDEX IF NOT EXISTS idx_items_owner ON items(owner_id);

-- ANAF e-Transport simulator (modules/anaf): one row per uploaded XML.
CREATE TABLE IF NOT EXISTS anaf_uploads (
  idx         INTEGER PRIMARY KEY,                    -- index_incarcare, starts at 5000000001
  owner_id    TEXT NOT NULL REFERENCES users(id),
  cif         TEXT NOT NULL,                         -- declarant CUI without RO
  xml         TEXT NOT NULL,
  kind        TEXT,                                  -- notificare, corectie, confirmare, ...
  state       TEXT NOT NULL,                         -- ok, nok, XML cu erori nepreluat de sistem
  uit         TEXT,
  errors      TEXT NOT NULL DEFAULT '[]',            -- JSON array of ANAF error texts
  summary     TEXT NOT NULL DEFAULT '{}',            -- JSON lista fields, worked out once at upload
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_anaf_uploads_owner ON anaf_uploads(owner_id, cif);

-- Drivers have no login (demo shortcut): the driver app picks its driver by id.
CREATE TABLE IF NOT EXISTS drivers (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL
);
-- The two demo drivers, same ids as the app's mock data.
INSERT OR IGNORE INTO drivers (id, name) VALUES ('d-1', 'Kovács István'), ('d-2', 'Pop Andrei');

-- One row per import shipment (docs/PROJECT.md §2.5). Status and driver are columns
-- (filtered on); every other field of the app's Shipment type is the JSON in data.
CREATE TABLE IF NOT EXISTS shipments (
  id          TEXT PRIMARY KEY,
  status      TEXT NOT NULL CHECK (status IN ('draft', 'needs_review', 'ready', 'submitted', 'declared', 'delivered', 'closed')),
  driver_id   TEXT REFERENCES drivers(id),
  data        TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipments_driver ON shipments(driver_id);
`;

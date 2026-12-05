/**
 * db/schema.ts
 *
 * What: the SQL that creates every table (run at each start; it only creates
 *       what is missing).
 * Why:  one readable place that shows exactly what is stored.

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

-- The template's example table, replaced by shipments: removed from older databases.
DROP TABLE IF EXISTS items;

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

-- A driver signs in on the phone with their CNP (and a PIN, if the office set one).
-- cnp_hash / pin_hash: added to older databases by db/database.ts (with the unique index).
CREATE TABLE IF NOT EXISTS drivers (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  cnp_hash  TEXT,                                    -- HMAC-SHA256 of the CNP (security/cnp.ts), never the CNP
  pin_hash  TEXT                                     -- argon2id hash of the PIN, never the PIN
);

-- One row per phone a driver is signed in on (the token carries the id). Logout deletes it.
CREATE TABLE IF NOT EXISTS driver_sessions (
  id          TEXT PRIMARY KEY,
  driver_id   TEXT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_driver_sessions_driver ON driver_sessions(driver_id);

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

-- The photo of a shipment document (invoice, CMR), checked to be a real image on upload.
CREATE TABLE IF NOT EXISTS document_images (
  document_id  TEXT PRIMARY KEY,                     -- Shipment.documents[].id
  shipment_id  TEXT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  media_type   TEXT NOT NULL,                        -- image/jpeg, image/png, image/webp, image/gif
  data         BLOB NOT NULL,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_document_images_shipment ON document_images(shipment_id);
`;

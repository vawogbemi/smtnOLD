-- SMTN Cargo schema for Cloudflare D1 (SQLite).
-- Mirrors the old Supabase tables so data can be copied across with the same
-- ids (old tracking links keep working). "references" is renamed to orders
-- because REFERENCES is an SQL keyword.

CREATE TABLE shipments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_updated TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  origin       TEXT NOT NULL CHECK (origin IN ('toronto', 'lagos')),
  destination  TEXT NOT NULL CHECK (destination IN ('toronto', 'lagos')),
  method       TEXT NOT NULL CHECK (method IN ('air', 'ocean')),
  packages     INTEGER NOT NULL DEFAULT 0,
  status       INTEGER NOT NULL DEFAULT 0 CHECK (status BETWEEN 0 AND 4)
);
CREATE INDEX shipments_open ON shipments (origin, destination, method, status);

CREATE TABLE customers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  name       TEXT NOT NULL DEFAULT '',
  phone      TEXT NOT NULL UNIQUE,
  email      TEXT NOT NULL DEFAULT '',
  address    TEXT NOT NULL DEFAULT ''
);

CREATE TABLE receivers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  name       TEXT NOT NULL DEFAULT '',
  phone      TEXT NOT NULL DEFAULT '',
  email      TEXT NOT NULL DEFAULT ''
);

CREATE TABLE orders (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  shipment_id  INTEGER NOT NULL REFERENCES shipments (id),
  sender_id    INTEGER NOT NULL REFERENCES customers (id),
  receiver_id  INTEGER REFERENCES receivers (id),
  description  TEXT NOT NULL DEFAULT '',
  notes        TEXT NOT NULL DEFAULT '',
  packages     INTEGER NOT NULL DEFAULT 0,
  total_weight REAL NOT NULL DEFAULT 0,
  small        INTEGER NOT NULL DEFAULT 0,
  large        INTEGER NOT NULL DEFAULT 0,
  paid         INTEGER NOT NULL DEFAULT 0,
  received     INTEGER NOT NULL DEFAULT 0,
  shipping     INTEGER NOT NULL DEFAULT 0,
  clearance    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX orders_shipment ON orders (shipment_id);
CREATE INDEX orders_sender ON orders (sender_id);

CREATE TABLE boxes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  order_id   INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  number     INTEGER NOT NULL,
  length     REAL NOT NULL DEFAULT 0,
  width      REAL NOT NULL DEFAULT 0,
  height     REAL NOT NULL DEFAULT 0,
  weight     REAL NOT NULL DEFAULT 0
);
CREATE INDEX boxes_order ON boxes (order_id);

CREATE TABLE delivery_requests (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  order_id   INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  address    TEXT NOT NULL DEFAULT '',
  phone      TEXT NOT NULL DEFAULT '',
  notes      TEXT NOT NULL DEFAULT '',
  handled    INTEGER NOT NULL DEFAULT 0
);

-- Every email the app sends or would send. Shown at /dashboard/outbox.
CREATE TABLE email_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  recipient  TEXT NOT NULL,
  subject    TEXT NOT NULL,
  html       TEXT NOT NULL,
  body_text  TEXT NOT NULL,
  status     TEXT NOT NULL CHECK (status IN ('sent', 'held', 'failed')),
  error      TEXT NOT NULL DEFAULT ''
);

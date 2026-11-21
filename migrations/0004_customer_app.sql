-- Customer self-serve app (/form and /account). Customers sign in with Clerk.

-- One row per Clerk user. customer_id is filled in when staff confirm their
-- first drop-off at the counter (in person), so nobody can claim someone
-- else's order history just by typing their phone number.
CREATE TABLE customer_accounts (
  user_id     TEXT PRIMARY KEY,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  email       TEXT NOT NULL DEFAULT '',
  name        TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL DEFAULT '',
  customer_id INTEGER REFERENCES customers (id) ON DELETE SET NULL
);
CREATE INDEX customer_accounts_customer ON customer_accounts (customer_id);

CREATE TABLE saved_receivers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES customer_accounts (user_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  email      TEXT NOT NULL DEFAULT '',
  UNIQUE (user_id, phone)
);

-- A drop-off the customer filled in before coming to the office. Staff scan
-- its QR code at the counter, weigh and measure, and it becomes an order.
CREATE TABLE dropoffs (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  code           TEXT NOT NULL UNIQUE,
  user_id        TEXT NOT NULL REFERENCES customer_accounts (user_id) ON DELETE CASCADE,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  origin         TEXT NOT NULL,
  destination    TEXT NOT NULL,
  method         TEXT NOT NULL,
  sender_name    TEXT NOT NULL,
  sender_phone   TEXT NOT NULL,
  sender_email   TEXT NOT NULL DEFAULT '',
  receiver_name  TEXT NOT NULL,
  receiver_phone TEXT NOT NULL,
  receiver_email TEXT NOT NULL DEFAULT '',
  description    TEXT NOT NULL,
  boxes          INTEGER NOT NULL DEFAULT 0,
  small          INTEGER NOT NULL DEFAULT 0,
  large          INTEGER NOT NULL DEFAULT 0,
  notes          TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'waiting', -- waiting | done | cancelled
  order_id       INTEGER REFERENCES orders (id) ON DELETE SET NULL
);
CREATE INDEX dropoffs_user ON dropoffs (user_id, id);
CREATE INDEX dropoffs_status ON dropoffs (status, id);

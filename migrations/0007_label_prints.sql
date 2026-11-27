-- How often each box label has been printed. One row per label once it has
-- been printed at least once; a label with no row has never been printed.
-- A label is an order's box (number = the box number) or, for orders without
-- box rows, one of its pieces (number = 1, 2, 3… within the order).
CREATE TABLE label_prints (
  order_id         INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  number           INTEGER NOT NULL,
  times            INTEGER NOT NULL DEFAULT 1,
  first_printed_at TEXT NOT NULL,
  last_printed_at  TEXT NOT NULL,
  PRIMARY KEY (order_id, number)
);

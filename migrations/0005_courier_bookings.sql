-- Courier bookings: staff buy a courier label (Shippo or EasyPost)
-- for a delivery request from /dashboard/deliveries. Empty strings mean
-- "not booked yet".
ALTER TABLE delivery_requests ADD COLUMN courier_provider TEXT NOT NULL DEFAULT '';
ALTER TABLE delivery_requests ADD COLUMN courier_carrier TEXT NOT NULL DEFAULT '';
ALTER TABLE delivery_requests ADD COLUMN courier_service TEXT NOT NULL DEFAULT '';
ALTER TABLE delivery_requests ADD COLUMN tracking_number TEXT NOT NULL DEFAULT '';
ALTER TABLE delivery_requests ADD COLUMN tracking_url TEXT NOT NULL DEFAULT '';
ALTER TABLE delivery_requests ADD COLUMN label_url TEXT NOT NULL DEFAULT '';
ALTER TABLE delivery_requests ADD COLUMN courier_cost REAL NOT NULL DEFAULT 0;
ALTER TABLE delivery_requests ADD COLUMN courier_currency TEXT NOT NULL DEFAULT '';
-- The provider's own id for the shipment/transaction, for refunds and support.
ALTER TABLE delivery_requests ADD COLUMN courier_ref TEXT NOT NULL DEFAULT '';
-- 1 when bought with a test/sandbox key: not a real shipment.
ALTER TABLE delivery_requests ADD COLUMN courier_test INTEGER NOT NULL DEFAULT 0;
ALTER TABLE delivery_requests ADD COLUMN booked_at TEXT;

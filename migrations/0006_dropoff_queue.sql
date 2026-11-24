-- Drop-offs become a queue: customers send the size and weight of each box,
-- staff check them and approve (which creates the order) or decline.
-- status is now: waiting | done (approved) | declined | cancelled
ALTER TABLE dropoffs ADD COLUMN box_sizes TEXT NOT NULL DEFAULT '[]'; -- JSON [{length,width,height,weight}], inches and kg
ALTER TABLE dropoffs ADD COLUMN decline_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE dropoffs ADD COLUMN reviewed_at TEXT;

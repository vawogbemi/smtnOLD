import type { BoxInput, City, Method } from "../types";

// Queries for the customer self-serve app (/form, /account). Customers are
// identified by their Clerk user id; everything here is scoped to that id.

export interface CustomerAccount {
  userId: string;
  email: string;
  name: string;
  phone: string;
  customerId: number | null;
}

export interface SavedReceiver {
  id: number;
  name: string;
  phone: string;
  email: string;
}

/** waiting = in the staff queue, done = approved (order created). */
export type DropoffStatus = "waiting" | "done" | "declined" | "cancelled";

export interface DropoffInput {
  from: City;
  to: City;
  method: Method;
  sender: { name: string; phone: string; email: string };
  receiver: { name: string; phone: string; email: string };
  description: string;
  /** Air only: the customer's own measurements, inches and kg. */
  boxSizes: BoxInput[];
  small: number;
  large: number;
  notes: string;
}

export interface Dropoff extends DropoffInput {
  boxes: number;
  declineReason: string;
  reviewedAt: string | null;
  id: number;
  code: string;
  userId: string;
  createdAt: string;
  status: DropoffStatus;
  orderId: number | null;
}

interface AccountRow {
  user_id: string;
  email: string;
  name: string;
  phone: string;
  customer_id: number | null;
}

interface DropoffRow {
  id: number;
  code: string;
  user_id: string;
  created_at: string;
  origin: City;
  destination: City;
  method: Method;
  sender_name: string;
  sender_phone: string;
  sender_email: string;
  receiver_name: string;
  receiver_phone: string;
  receiver_email: string;
  description: string;
  boxes: number;
  small: number;
  large: number;
  notes: string;
  status: DropoffStatus;
  order_id: number | null;
  box_sizes: string;
  decline_reason: string;
  reviewed_at: string | null;
}

const toAccount = (r: AccountRow): CustomerAccount => ({
  userId: r.user_id,
  email: r.email,
  name: r.name,
  phone: r.phone,
  customerId: r.customer_id,
});

const toDropoff = (r: DropoffRow): Dropoff => ({
  id: r.id,
  code: r.code,
  userId: r.user_id,
  createdAt: r.created_at,
  from: r.origin,
  to: r.destination,
  method: r.method,
  sender: { name: r.sender_name, phone: r.sender_phone, email: r.sender_email },
  receiver: { name: r.receiver_name, phone: r.receiver_phone, email: r.receiver_email },
  description: r.description,
  boxes: r.boxes,
  boxSizes: parseSizes(r.box_sizes),
  small: r.small,
  large: r.large,
  notes: r.notes,
  status: r.status,
  orderId: r.order_id,
  declineReason: r.decline_reason,
  reviewedAt: r.reviewed_at,
});

function parseSizes(json: string): BoxInput[] {
  try {
    const list = JSON.parse(json);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// No 0/O or 1/I so codes are easy to read out loud.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

export function customerApp(db: D1Database) {
  return {
    async account(userId: string) {
      const row = await db.prepare("SELECT * FROM customer_accounts WHERE user_id = ?").bind(userId).first<AccountRow>();
      return row ? toAccount(row) : null;
    },

    async ensureAccount(userId: string, email: string) {
      await db
        .prepare(
          `INSERT INTO customer_accounts (user_id, email) VALUES (?, ?)
           ON CONFLICT (user_id) DO UPDATE SET email = excluded.email WHERE excluded.email <> ''`,
        )
        .bind(userId, email)
        .run();
      return (await this.account(userId))!;
    },

    /**
     * Sign-in emails are verified by Clerk, so if exactly one customer on file
     * has this email, it's safe to show them their order history.
     */
    async linkByEmail(userId: string, email: string) {
      if (!email) return null;
      const { results } = await db
        .prepare("SELECT id FROM customers WHERE lower(email) = lower(?) LIMIT 2")
        .bind(email)
        .all<{ id: number }>();
      if (results.length !== 1) return null;
      await db
        .prepare("UPDATE customer_accounts SET customer_id = ? WHERE user_id = ? AND customer_id IS NULL")
        .bind(results[0].id, userId)
        .run();
      return results[0].id;
    },

    async updateProfile(userId: string, profile: { name: string; phone: string }) {
      await db
        .prepare("UPDATE customer_accounts SET name = ?, phone = ? WHERE user_id = ?")
        .bind(profile.name, profile.phone, userId)
        .run();
    },

    async receivers(userId: string): Promise<SavedReceiver[]> {
      const { results } = await db
        .prepare("SELECT id, name, phone, email FROM saved_receivers WHERE user_id = ? ORDER BY name COLLATE NOCASE")
        .bind(userId)
        .all<SavedReceiver>();
      return results;
    },

    async saveReceiver(userId: string, r: { name: string; phone: string; email: string }) {
      await db
        .prepare(
          `INSERT INTO saved_receivers (user_id, name, phone, email) VALUES (?, ?, ?, ?)
           ON CONFLICT (user_id, phone) DO UPDATE SET name = excluded.name, email = excluded.email`,
        )
        .bind(userId, r.name, r.phone, r.email)
        .run();
    },

    async deleteReceiver(userId: string, id: number) {
      await db.prepare("DELETE FROM saved_receivers WHERE id = ? AND user_id = ?").bind(id, userId).run();
    },

    async createDropoff(userId: string, input: DropoffInput) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = newCode();
        const taken = await db.prepare("SELECT 1 FROM dropoffs WHERE code = ?").bind(code).first();
        if (taken) continue;
        await db
          .prepare(
            `INSERT INTO dropoffs (code, user_id, origin, destination, method, sender_name, sender_phone, sender_email,
               receiver_name, receiver_phone, receiver_email, description, boxes, box_sizes, small, large, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            code,
            userId,
            input.from,
            input.to,
            input.method,
            input.sender.name,
            input.sender.phone,
            input.sender.email,
            input.receiver.name,
            input.receiver.phone,
            input.receiver.email,
            input.description,
            input.boxSizes.length,
            JSON.stringify(input.boxSizes),
            input.small,
            input.large,
            input.notes,
          )
          .run();
        return code;
      }
      throw new Error("Could not create a drop-off code.");
    },

    async dropoffs(userId: string) {
      const { results } = await db
        .prepare("SELECT * FROM dropoffs WHERE user_id = ? AND status <> 'cancelled' ORDER BY id DESC LIMIT 50")
        .bind(userId)
        .all<DropoffRow>();
      return results.map(toDropoff);
    },

    /** For the customer: only their own drop-off. */
    async dropoff(userId: string, code: string) {
      const row = await db
        .prepare("SELECT * FROM dropoffs WHERE code = ? AND user_id = ?")
        .bind(code.toUpperCase(), userId)
        .first<DropoffRow>();
      return row ? toDropoff(row) : null;
    },

    async cancelDropoff(userId: string, code: string) {
      await db
        .prepare("UPDATE dropoffs SET status = 'cancelled' WHERE code = ? AND user_id = ? AND status = 'waiting'")
        .bind(code.toUpperCase(), userId)
        .run();
    },

    // Staff side.

    async dropoffByCode(code: string) {
      const row = await db
        .prepare("SELECT * FROM dropoffs WHERE code = ?")
        .bind(code.trim().toUpperCase())
        .first<DropoffRow>();
      return row ? toDropoff(row) : null;
    },

    async recentDropoffs() {
      const { results } = await db
        .prepare(
          `SELECT * FROM dropoffs
            WHERE status = 'waiting' OR (status <> 'cancelled' AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-14 days'))
            ORDER BY status = 'waiting' DESC, id DESC
            LIMIT 200`,
        )
        .all<DropoffRow>();
      return results.map(toDropoff);
    },

    async waitingCount() {
      const row = await db.prepare("SELECT COUNT(*) AS n FROM dropoffs WHERE status = 'waiting'").first<{ n: number }>();
      return row?.n ?? 0;
    },

    /**
     * Staff approved the drop-off and created its order. Only link the
     * customer's account to the order's sender record if that record is new
     * (this is its only order): a phone number typed into a form is not proof
     * that someone owns another customer's history.
     */
    async completeDropoff(code: string, orderId: number) {
      const dropoff = await this.dropoffByCode(code);
      if (!dropoff || dropoff.status !== "waiting") return;
      const sender = await db
        .prepare(
          `SELECT o.sender_id AS id, (SELECT COUNT(*) FROM orders x WHERE x.sender_id = o.sender_id) AS n
             FROM orders o WHERE o.id = ?`,
        )
        .bind(orderId)
        .first<{ id: number | null; n: number }>();
      const writes = [
        db
          .prepare("UPDATE dropoffs SET status = 'done', order_id = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
          .bind(orderId, dropoff.id),
      ];
      if (sender?.id && sender.n === 1) {
        writes.push(
          db.prepare("UPDATE customer_accounts SET customer_id = ? WHERE user_id = ? AND customer_id IS NULL").bind(sender.id, dropoff.userId),
        );
      }
      await db.batch(writes);
    },

    async declineDropoff(code: string, reason: string) {
      await db
        .prepare(
          "UPDATE dropoffs SET status = 'declined', decline_reason = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE code = ? AND status = 'waiting'",
        )
        .bind(reason, code.trim().toUpperCase())
        .run();
    },
  };
}

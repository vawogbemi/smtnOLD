import { firstName } from "../format";
import type {
  Box,
  City,
  Customer,
  CustomerSummary,
  DeliveryJob,
  DeliveryRequest,
  LabelPrint,
  Method,
  NewOrderInput,
  Order,
  OrderWithShipment,
  Shipment,
  ShipmentStatus,
} from "../types";
import { computeStats } from "./stats";
import type { DataStore } from "./store";

// ---------------------------------------------------------------- row shapes

interface ShipmentRow {
  id: number;
  created_at: string;
  last_updated: string;
  origin: City;
  destination: City;
  method: Method;
  packages: number;
  status: number;
}

interface OrderRow {
  id: number;
  created_at: string;
  shipment_id: number;
  sender_id: number;
  receiver_id: number | null;
  description: string;
  notes: string;
  packages: number;
  total_weight: number;
  small: number;
  large: number;
  paid: number;
  received: number;
  shipping: number;
  clearance: number;
  s_name: string | null;
  s_phone: string | null;
  s_email: string | null;
  s_created_at: string | null;
  r_name: string | null;
  r_phone: string | null;
  r_email: string | null;
}

interface BoxRow {
  id: number;
  order_id: number;
  number: number;
  length: number;
  width: number;
  height: number;
  weight: number;
}

const ORDER_SELECT = `
  SELECT o.*, c.name AS s_name, c.phone AS s_phone, c.email AS s_email,
         c.created_at AS s_created_at, r.name AS r_name, r.phone AS r_phone,
         r.email AS r_email
  FROM orders o
  LEFT JOIN customers c ON c.id = o.sender_id
  LEFT JOIN receivers r ON r.id = o.receiver_id`;

const toShipment = (row: ShipmentRow): Shipment => ({
  id: row.id,
  createdAt: row.created_at,
  lastUpdated: row.last_updated,
  from: row.origin,
  to: row.destination,
  method: row.method,
  packages: row.packages,
  status: row.status as ShipmentStatus,
});

const toOrder = (row: OrderRow): Order => ({
  id: row.id,
  createdAt: row.created_at,
  shipmentId: row.shipment_id,
  description: row.description,
  notes: row.notes,
  packages: row.packages,
  totalWeight: row.total_weight,
  small: row.small,
  large: row.large,
  paid: !!row.paid,
  received: !!row.received,
  shipping: row.shipping,
  clearance: row.clearance,
  sender:
    row.s_phone !== null
      ? {
          id: row.sender_id,
          createdAt: row.s_created_at ?? row.created_at,
          name: row.s_name ?? "",
          phone: row.s_phone,
          email: row.s_email ?? "",
        }
      : null,
  receiver:
    row.receiver_id !== null && row.r_phone !== null
      ? {
          id: row.receiver_id,
          name: row.r_name ?? "",
          phone: row.r_phone,
          email: row.r_email ?? "",
        }
      : null,
});

const toBox = (row: BoxRow): Box => ({
  id: row.id,
  orderId: row.order_id,
  number: row.number,
  length: row.length,
  width: row.width,
  height: row.height,
  weight: row.weight,
});

interface LabelPrintRow {
  order_id: number;
  number: number;
  times: number;
  first_printed_at: string;
  last_printed_at: string;
}

const toLabelPrint = (row: LabelPrintRow): LabelPrint => ({
  orderId: row.order_id,
  number: row.number,
  times: row.times,
  firstPrintedAt: row.first_printed_at,
  lastPrintedAt: row.last_printed_at,
});

const now = () => new Date().toISOString();

// --------------------------------------------------------------------- store

interface DeliveryRow {
  id: number;
  created_at: string;
  order_id: number;
  kind: string;
  address: string;
  phone: string;
  notes: string;
  handled: number;
  // From 0005_courier_bookings.sql.
  courier_provider: string;
  courier_carrier: string;
  courier_service: string;
  tracking_number: string;
  tracking_url: string;
  label_url: string;
  courier_cost: number;
  courier_currency: string;
  courier_ref: string;
  courier_test: number;
  booked_at: string | null;
}

const toDelivery = (r: DeliveryRow): DeliveryRequest => ({
  id: r.id,
  createdAt: r.created_at,
  kind: r.kind,
  address: r.address,
  phone: r.phone,
  notes: r.notes,
  handled: r.handled === 1,
  booking: r.booked_at
    ? {
        provider: r.courier_provider,
        carrier: r.courier_carrier,
        service: r.courier_service,
        trackingNumber: r.tracking_number,
        trackingUrl: r.tracking_url,
        labelUrl: r.label_url,
        cost: r.courier_cost,
        currency: r.courier_currency,
        ref: r.courier_ref,
        test: r.courier_test === 1,
        bookedAt: r.booked_at,
      }
    : null,
});

type JobRow = DeliveryRow & {
  r_name: string | null;
  r_phone: string | null;
  r_email: string | null;
  packages: number;
  paid: number;
  received: number;
  status: ShipmentStatus;
  destination: City;
};

const JOB_SELECT = `SELECT d.*, r.name AS r_name, r.phone AS r_phone, r.email AS r_email, o.packages, o.paid,
                           o.received, s.status, s.destination
                      FROM delivery_requests d
                      JOIN orders o ON o.id = d.order_id
                      JOIN shipments s ON s.id = o.shipment_id
                      LEFT JOIN receivers r ON r.id = o.receiver_id`;

const toJob = (r: JobRow): DeliveryJob => ({
  ...toDelivery(r),
  orderId: r.order_id,
  receiverName: r.r_name ?? "",
  receiverPhone: r.r_phone ?? "",
  receiverEmail: r.r_email ?? "",
  packages: r.packages,
  paid: r.paid === 1,
  received: r.received === 1,
  status: r.status,
  to: r.destination,
});

export function d1Store(db: D1Database): DataStore {
  const all = async <T>(sql: string, ...params: unknown[]) =>
    (await db.prepare(sql).bind(...params).all<T>()).results;
  const first = <T>(sql: string, ...params: unknown[]) =>
    db.prepare(sql).bind(...params).first<T>();

  async function withShipments(orders: Order[]): Promise<OrderWithShipment[]> {
    const ids = [...new Set(orders.map((o) => o.shipmentId))];
    if (ids.length === 0) return [];
    const rows = await all<ShipmentRow>(
      `SELECT * FROM shipments WHERE id IN (${ids.map(() => "?").join(",")})`,
      ...ids,
    );
    const byId = new Map(rows.map((r) => [r.id, toShipment(r)]));
    return orders.map((o) => ({ ...o, shipment: byId.get(o.shipmentId) ?? null }));
  }

  const store: DataStore = {
    async tracking(id) {
      const row = await first<OrderRow & ShipmentRow & { s_status: number }>(
        `SELECT o.*, r.name AS r_name, s.status AS s_status, s.last_updated,
                s.origin, s.destination, s.method
         FROM orders o
         JOIN shipments s ON s.id = o.shipment_id
         LEFT JOIN receivers r ON r.id = o.receiver_id
         WHERE o.id = ?`,
        id,
      );
      if (!row) return null;
      return {
        id: row.id,
        createdAt: row.created_at,
        status: row.s_status as ShipmentStatus,
        lastUpdated: row.last_updated,
        from: row.origin,
        to: row.destination,
        method: row.method,
        packages: row.packages,
        totalWeight: row.total_weight,
        small: row.small,
        large: row.large,
        paid: !!row.paid,
        received: !!row.received,
        receiverFirstName: firstName(row.r_name),
      };
    },

    async pickupPass(id) {
      const tracking = await store.tracking(id);
      if (!tracking) return null;
      const order = await first<OrderRow>(`${ORDER_SELECT} WHERE o.id = ?`, id);
      const boxes = await all<{ number: number }>(
        "SELECT number FROM boxes WHERE order_id = ? ORDER BY number",
        id,
      );
      return {
        ...tracking,
        receiverName: order?.r_name ?? "",
        boxNumbers: boxes.map((b) => b.number),
        shipping: order?.shipping ?? 0,
        clearance: order?.clearance ?? 0,
      };
    },

    async stats() {
      const [shipments, orders] = await Promise.all([
        all<ShipmentRow>("SELECT * FROM shipments"),
        all<OrderRow>(`${ORDER_SELECT}`),
      ]);
      return computeStats(shipments.map(toShipment), orders.map(toOrder));
    },

    async listShipments() {
      return (await all<ShipmentRow>("SELECT * FROM shipments ORDER BY id DESC")).map(toShipment);
    },

    async getShipment(id) {
      const row = await first<ShipmentRow>("SELECT * FROM shipments WHERE id = ?", id);
      return row ? toShipment(row) : null;
    },

    async advanceShipment(id) {
      await db
        .prepare(
          "UPDATE shipments SET status = status + 1, last_updated = ? WHERE id = ? AND status < 4",
        )
        .bind(now(), id)
        .run();
      return store.getShipment(id);
    },

    async ordersForShipment(id) {
      return (await all<OrderRow>(`${ORDER_SELECT} WHERE o.shipment_id = ? ORDER BY o.id`, id)).map(
        toOrder,
      );
    },

    async recentOrders(limit) {
      const rows = await all<OrderRow>(`${ORDER_SELECT} ORDER BY o.id DESC LIMIT ?`, limit);
      return withShipments(rows.map(toOrder));
    },

    async getOrder(id) {
      const row = await first<OrderRow>(`${ORDER_SELECT} WHERE o.id = ?`, id);
      if (!row) return null;
      const [order] = await withShipments([toOrder(row)]);
      const boxes = await all<BoxRow>("SELECT * FROM boxes WHERE order_id = ? ORDER BY number", id);
      return { order, boxes: boxes.map(toBox) };
    },

    async boxesForShipment(id) {
      const rows = await all<BoxRow>(
        `SELECT b.* FROM boxes b JOIN orders o ON o.id = b.order_id
         WHERE o.shipment_id = ? ORDER BY b.number`,
        id,
      );
      return rows.map(toBox);
    },

    async labelPrints(scope) {
      const rows =
        "orderId" in scope
          ? await all<LabelPrintRow>("SELECT * FROM label_prints WHERE order_id = ?", scope.orderId)
          : await all<LabelPrintRow>(
              `SELECT p.* FROM label_prints p JOIN orders o ON o.id = p.order_id
               WHERE o.shipment_id = ?`,
              scope.shipmentId,
            );
      return rows.map(toLabelPrint);
    },

    async recordLabelPrints(labels) {
      if (!labels.length) return;
      const at = now();
      await db.batch(
        labels.map((l) =>
          db
            .prepare(
              `INSERT INTO label_prints (order_id, number, times, first_printed_at, last_printed_at)
               VALUES (?, ?, 1, ?, ?)
               ON CONFLICT (order_id, number)
               DO UPDATE SET times = times + 1, last_printed_at = excluded.last_printed_at`,
            )
            .bind(l.orderId, l.number, at, at),
        ),
      );
    },

    async createOrder(input: NewOrderInput) {
      // Sender: reuse by phone, keep their email current.
      let sender = await first<{ id: number; email: string }>(
        "SELECT id, email FROM customers WHERE phone = ?",
        input.sender.phone,
      );
      if (!sender) {
        sender = await first<{ id: number; email: string }>(
          "INSERT INTO customers (name, phone, email) VALUES (?, ?, ?) RETURNING id, email",
          input.sender.name,
          input.sender.phone,
          input.sender.email,
        );
      } else if (input.sender.email && input.sender.email !== sender.email) {
        await db
          .prepare("UPDATE customers SET email = ? WHERE id = ?")
          .bind(input.sender.email, sender.id)
          .run();
      }
      if (!sender) throw new Error("Could not save the sender.");

      // Orders join the newest open shipment on the same lane, or start one.
      let shipment = await first<ShipmentRow>(
        `SELECT * FROM shipments WHERE origin = ? AND destination = ? AND method = ?
         AND status = 0 ORDER BY id DESC LIMIT 1`,
        input.from,
        input.to,
        input.method,
      );
      if (!shipment) {
        shipment = await first<ShipmentRow>(
          "INSERT INTO shipments (origin, destination, method) VALUES (?, ?, ?) RETURNING *",
          input.from,
          input.to,
          input.method,
        );
      }
      if (!shipment) throw new Error("Could not open a shipment.");

      const receiver = await first<{ id: number }>(
        "INSERT INTO receivers (name, phone, email) VALUES (?, ?, ?) RETURNING id",
        input.receiver.name,
        input.receiver.phone,
        input.receiver.email,
      );

      const air = input.method === "air";
      const packages = air ? input.boxes.length : input.small + input.large;
      const order = await first<{ id: number }>(
        `INSERT INTO orders (shipment_id, sender_id, receiver_id, description, notes, packages,
           total_weight, small, large, paid, shipping, clearance)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        shipment.id,
        sender.id,
        receiver?.id ?? null,
        input.description,
        input.notes,
        packages,
        air ? input.totalWeight : 0,
        air ? 0 : input.small,
        air ? 0 : input.large,
        input.paid ? 1 : 0,
        input.shipping,
        input.clearance,
      );
      if (!order) throw new Error("Could not save the order.");

      // Box numbers continue the shipment's running count. One batch so the
      // numbers and the shipment total move together.
      const statements = input.boxes
        .filter(() => air)
        .map((box, i) =>
          db
            .prepare(
              `INSERT INTO boxes (order_id, number, length, width, height, weight)
               VALUES (?, (SELECT packages FROM shipments WHERE id = ?) + ?, ?, ?, ?, ?)`,
            )
            .bind(order.id, shipment.id, i + 1, box.length, box.width, box.height, box.weight),
        );
      statements.push(
        db
          .prepare("UPDATE shipments SET packages = packages + ?, last_updated = ? WHERE id = ?")
          .bind(packages, now(), shipment.id),
      );
      await db.batch(statements);

      const created = await store.getOrder(order.id);
      if (!created) throw new Error("Order vanished after saving.");
      return created.order;
    },

    async updateOrder(id, patch) {
      await db
        .prepare(
          "UPDATE orders SET description = ?, notes = ?, shipping = ?, clearance = ? WHERE id = ?",
        )
        .bind(patch.description, patch.notes, patch.shipping, patch.clearance, id)
        .run();
    },

    async updateReceiver(orderId, patch) {
      const order = await first<{ receiver_id: number | null }>(
        "SELECT receiver_id FROM orders WHERE id = ?",
        orderId,
      );
      if (!order) return;
      if (order.receiver_id !== null) {
        await db
          .prepare("UPDATE receivers SET name = ?, phone = ?, email = ? WHERE id = ?")
          .bind(patch.name, patch.phone, patch.email, order.receiver_id)
          .run();
        return;
      }
      const created = await first<{ id: number }>(
        "INSERT INTO receivers (name, phone, email) VALUES (?, ?, ?) RETURNING id",
        patch.name,
        patch.phone,
        patch.email,
      );
      if (created) {
        await db.prepare("UPDATE orders SET receiver_id = ? WHERE id = ?").bind(created.id, orderId).run();
      }
    },

    async setPaid(id, paid) {
      await db.prepare("UPDATE orders SET paid = ? WHERE id = ?").bind(paid ? 1 : 0, id).run();
    },

    async setReceived(id, received) {
      await db
        .prepare("UPDATE orders SET received = ? WHERE id = ?")
        .bind(received ? 1 : 0, id)
        .run();
    },

    async deleteOrder(id) {
      const order = await first<{ shipment_id: number; packages: number }>(
        "SELECT shipment_id, packages FROM orders WHERE id = ?",
        id,
      );
      if (!order) return;
      await db.batch([
        db.prepare("DELETE FROM boxes WHERE order_id = ?").bind(id),
        db.prepare("DELETE FROM delivery_requests WHERE order_id = ?").bind(id),
        db.prepare("DELETE FROM label_prints WHERE order_id = ?").bind(id),
        db.prepare("DELETE FROM orders WHERE id = ?").bind(id),
        db
          .prepare("UPDATE shipments SET packages = MAX(0, packages - ?) WHERE id = ?")
          .bind(order.packages, order.shipment_id),
      ]);
    },

    async listCustomers() {
      const rows = await all<Customer & { created_at: string; orders: number; unpaid: number; last_order_at: string | null }>(
        `SELECT c.id, c.created_at, c.name, c.phone, c.email,
                COUNT(o.id) AS orders,
                COALESCE(SUM(CASE WHEN o.paid = 0 THEN 1 ELSE 0 END), 0) AS unpaid,
                MAX(o.created_at) AS last_order_at
         FROM customers c LEFT JOIN orders o ON o.sender_id = c.id
         GROUP BY c.id ORDER BY c.name COLLATE NOCASE`,
      );
      return rows.map(
        (r): CustomerSummary => ({
          id: r.id,
          createdAt: r.created_at,
          name: r.name,
          phone: r.phone,
          email: r.email,
          orders: r.orders,
          unpaid: r.unpaid,
          lastOrderAt: r.last_order_at,
        }),
      );
    },

    async getCustomer(id) {
      const row = await first<Customer & { created_at: string }>(
        "SELECT * FROM customers WHERE id = ?",
        id,
      );
      return row
        ? { id: row.id, createdAt: row.created_at, name: row.name, phone: row.phone, email: row.email }
        : null;
    },

    async findCustomerByPhone(phone) {
      const row = await first<{ id: number }>("SELECT id FROM customers WHERE phone = ?", phone);
      return row ? store.getCustomer(row.id) : null;
    },

    async ordersForCustomer(id) {
      const rows = await all<OrderRow>(`${ORDER_SELECT} WHERE o.sender_id = ? ORDER BY o.id DESC`, id);
      return withShipments(rows.map(toOrder));
    },

    async updateCustomer(id, patch) {
      const taken = await first<{ id: number }>(
        "SELECT id FROM customers WHERE phone = ? AND id <> ?",
        patch.phone,
        id,
      );
      if (taken) return "phone-taken";
      await db
        .prepare("UPDATE customers SET name = ?, email = ?, phone = ? WHERE id = ?")
        .bind(patch.name, patch.email, patch.phone, id)
        .run();
      return "ok";
    },

    async addDeliveryRequest(request) {
      await db
        .prepare(
          "INSERT INTO delivery_requests (order_id, kind, address, phone, notes) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(request.orderId, request.kind, request.address, request.phone, request.notes)
        .run();
    },

    async createStaffDelivery(orderId, phone) {
      const result = await db
        .prepare(
          "INSERT INTO delivery_requests (order_id, kind, address, phone, notes) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(orderId, "Staff courier", "", phone, "Started by staff from the order reference.")
        .run();
      const id = result.meta.last_row_id;
      if (!id) throw new Error("Could not start the courier booking.");
      return id;
    },

    async deliveryRequests(orderId) {
      const rows = await all<DeliveryRow>(
        "SELECT * FROM delivery_requests WHERE order_id = ? ORDER BY id DESC",
        orderId,
      );
      return rows.map(toDelivery);
    },

    async deliveryJobs() {
      const rows = await all<JobRow>(`${JOB_SELECT} ORDER BY d.handled, d.id DESC LIMIT 500`);
      return rows.map(toJob);
    },

    async deliveryJob(id) {
      const row = await first<JobRow>(`${JOB_SELECT} WHERE d.id = ?`, id);
      if (!row) return null;
      const boxes = await all<BoxRow>("SELECT * FROM boxes WHERE order_id = ? ORDER BY number", row.order_id);
      return { job: toJob(row), boxes: boxes.map(toBox) };
    },

    async saveCourierBooking(id, b) {
      await db
        .prepare(
          `UPDATE delivery_requests
              SET courier_provider = ?, courier_carrier = ?, courier_service = ?, tracking_number = ?,
                  tracking_url = ?, label_url = ?, courier_cost = ?, courier_currency = ?, courier_ref = ?,
                  courier_test = ?, booked_at = ?, handled = 1
            WHERE id = ?`,
        )
        .bind(
          b.provider,
          b.carrier,
          b.service,
          b.trackingNumber,
          b.trackingUrl,
          b.labelUrl,
          b.cost,
          b.currency,
          b.ref,
          b.test ? 1 : 0,
          now(),
          id,
        )
        .run();
    },

    async openDeliveryCount() {
      const row = await first<{ n: number }>(
        "SELECT COUNT(*) AS n FROM delivery_requests d JOIN orders o ON o.id = d.order_id WHERE d.handled = 0",
      );
      return row?.n ?? 0;
    },

    async setDeliveryHandled(id, handled) {
      await db
        .prepare("UPDATE delivery_requests SET handled = ? WHERE id = ?")
        .bind(handled ? 1 : 0, id)
        .run();
    },

    async logEmail(entry) {
      await db
        .prepare(
          "INSERT INTO email_log (recipient, subject, html, body_text, status, error) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(entry.to, entry.subject, entry.html, entry.text, entry.status, entry.error ?? "")
        .run();
    },

    async emails(limit) {
      const rows = await all<{
        id: number;
        created_at: string;
        recipient: string;
        subject: string;
        html: string;
        body_text: string;
        status: "sent" | "held" | "failed";
        error: string;
      }>("SELECT * FROM email_log ORDER BY id DESC LIMIT ?", limit);
      return rows.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        to: r.recipient,
        subject: r.subject,
        html: r.html,
        text: r.body_text,
        status: r.status,
        error: r.error,
      }));
    },

    async isEmpty() {
      const row = await first<{ n: number }>("SELECT COUNT(*) AS n FROM shipments");
      return !row || row.n === 0;
    },
  };
  return store;
}

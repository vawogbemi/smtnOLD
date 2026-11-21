import { quoteAir, quoteOcean } from "../pricing";
import type { City, Method, ShipmentStatus } from "../types";

// Sample data for local development (DEMO=1). Every name, phone number and
// email is made up: 555 numbers and example.com addresses.

const daysAgo = (days: number, hour = 11) => {
  const d = new Date();
  d.setTime(d.getTime() - days * 86_400_000);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
};

const SENDERS: [string, string, string][] = [
  ["Adaeze Okafor", "+14165550142", "adaeze.okafor@example.com"],
  ["Tunde Bakare", "+16475550178", "tunde.b@example.com"],
  ["Chloé Tremblay", "+14375550113", "chloe.tremblay@example.com"],
  ["Ifeoma Nwosu", "+19055550191", ""],
  ["Kelechi Eze", "+14165550127", "kelechi.eze@example.com"],
  ["Bola Adeyemi", "+2348010000142", "bola.adeyemi@example.com"],
  ["Marcus Bell", "+16475550166", "marcus.bell@example.com"],
  ["Funmi Alade", "+2348030000188", ""],
  ["Chidi Obi", "+14165550109", "chidi.obi@example.com"],
  ["Ngozi Uche", "+2348050000123", "ngozi.uche@example.com"],
];

const RECEIVERS: [string, string, string][] = [
  ["Emeka Okafor", "+2348020000155", "emeka.okafor@example.com"],
  ["Yetunde Bakare", "+2348060000171", ""],
  ["Samuel Nwosu", "+2348090000104", "samuel.n@example.com"],
  ["Grace Eze", "+2348070000136", ""],
  ["Daniel Adeyemi", "+14165550188", "daniel.adeyemi@example.com"],
  ["Amaka Obi", "+2348040000119", ""],
  ["Joy Alade", "+16475550122", "joy.alade@example.com"],
  ["Peter Uche", "+14375550145", ""],
];

const DESCRIPTIONS = [
  "Clothes, shoes and toiletries",
  "Laptop and accessories",
  "Foodstuff: ogbono, crayfish, garri",
  "Baby items and formula",
  "Documents and books",
  "Hair products and wigs",
  "Kitchen appliances",
];

const SHIPMENTS: [City, City, Method, ShipmentStatus, number][] = [
  ["toronto", "lagos", "ocean", 4, 40],
  ["lagos", "toronto", "air", 4, 26],
  ["toronto", "lagos", "air", 4, 19],
  ["toronto", "lagos", "air", 3, 12],
  ["lagos", "toronto", "air", 2, 5],
  ["toronto", "lagos", "air", 2, 6],
  ["toronto", "lagos", "ocean", 1, 9],
  ["lagos", "toronto", "air", 0, 1],
  ["toronto", "lagos", "air", 0, 2],
];

export async function seedDemo(db: D1Database) {
  const statements: D1PreparedStatement[] = [];
  const q = (sql: string, ...params: unknown[]) => statements.push(db.prepare(sql).bind(...params));

  SENDERS.forEach(([name, phone, email], i) =>
    q(
      "INSERT INTO customers (id, created_at, name, phone, email) VALUES (?, ?, ?, ?, ?)",
      301 + i,
      daysAgo(400 - i * 30),
      name,
      phone,
      email,
    ),
  );

  let orderId = 1400;
  let receiverId = 600;
  let person = 0;

  SHIPMENTS.forEach(([from, to, method, status, age], s) => {
    const shipmentId = 41 + s;
    q(
      `INSERT INTO shipments (id, created_at, last_updated, origin, destination, method, packages, status)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      shipmentId,
      daysAgo(age),
      daysAgo(Math.max(0, age - status * 3), 15),
      from,
      to,
      method,
      status,
    );

    let packages = 0;
    const orderCount = 2 + (shipmentId % 3);
    for (let i = 0; i < orderCount; i++) {
      orderId += 1;
      receiverId += 1;
      const [rName, rPhone, rEmail] = RECEIVERS[person % RECEIVERS.length];
      const senderId = 301 + (person % SENDERS.length);
      person += 1;
      q("INSERT INTO receivers (id, name, phone, email) VALUES (?, ?, ?, ?)", receiverId, rName, rPhone, rEmail);

      let count = 0;
      let totalWeight = 0;
      let small = 0;
      let large = 0;
      let shipping: number;
      let clearance = 0;
      const boxes: [number, number, number, number, number][] = [];
      if (method === "air") {
        const boxCount = 1 + ((orderId + i) % 3);
        for (let b = 0; b < boxCount; b++) {
          const weight = 6 + ((orderId * 7 + b * 5) % 18);
          boxes.push([packages + b + 1, 18 + (b % 3) * 4, 14 + (b % 2) * 4, 12 + (b % 3) * 2, weight]);
          totalWeight += weight;
        }
        count = boxCount;
        const quote = quoteAir(from, to, totalWeight);
        shipping = quote.shipping;
        clearance = quote.clearance;
      } else {
        small = orderId % 2;
        large = 1 + (orderId % 2);
        count = small + large;
        shipping = quoteOcean(from, to, small, large).shipping;
      }
      packages += count;

      const paid = status >= 3 ? i % 3 !== 0 : i % 2 === 0;
      q(
        `INSERT INTO orders (id, created_at, shipment_id, sender_id, receiver_id, description, notes,
           packages, total_weight, small, large, paid, received, shipping, clearance)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        orderId,
        daysAgo(age + 1 - i * 0.2, 10 + i),
        shipmentId,
        senderId,
        receiverId,
        DESCRIPTIONS[(shipmentId + i) % DESCRIPTIONS.length],
        i === 1 ? "Fragile. Keep upright." : "",
        count,
        totalWeight,
        small,
        large,
        paid ? 1 : 0,
        status === 4 && i === 0 ? 1 : 0,
        shipping,
        clearance,
      );
      // A few sample delivery requests on orders that have arrived.
      if (status >= 3 && (i === 1 || i === 2)) {
        const kind = ["Our driver", "Courier", "Uber"][(orderId + i) % 3];
        q(
          "INSERT INTO delivery_requests (order_id, created_at, kind, address, phone, notes, handled) VALUES (?, ?, ?, ?, ?, ?, ?)",
          orderId,
          daysAgo(i, 9 + i),
          kind,
          kind === "Uber" ? "" : ["14 Admiralty Way, Lekki Phase 1, Lagos", "7 Allen Avenue, Ikeja, Lagos"][i % 2],
          rPhone,
          i === 1 ? "Call when you're at the gate." : "",
          status === 4 && i === 2 ? 1 : 0,
        );
      }
      for (const [number, l, w, h, kg] of boxes) {
        q(
          "INSERT INTO boxes (order_id, number, length, width, height, weight) VALUES (?, ?, ?, ?, ?, ?)",
          orderId,
          number,
          l,
          w,
          h,
          kg,
        );
      }
    }
    q("UPDATE shipments SET packages = ? WHERE id = ?", packages, shipmentId);
  });

  await db.batch(statements);
}

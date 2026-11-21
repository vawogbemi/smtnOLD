// One-time copy of the old Supabase data into Cloudflare D1.
//
// READ-ONLY: this script only sends GET requests to Supabase. It writes a SQL
// file; nothing reaches D1 until you run the wrangler command it prints.
//
//   node --env-file=.env scripts/export-supabase.mjs > supabase-export.sql
//
// (.env holds SUPABASE_URL and SUPABASE_SERVICE_ROLE from the old app.)
//   npx wrangler d1 execute smtnold --remote --file supabase-export.sql
//
// Ids are kept, so old tracking links (/o/<id>) keep working.

const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE (or run with --env-file=.env).");
  process.exit(1);
}

async function fetchAll(table) {
  const rows = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const res = await fetch(`${url}/rest/v1/${table}?select=*&order=id.asc`, {
      method: "GET",
      headers: {
        apikey: key,
        // Legacy service_role keys are JWTs and go in Authorization too;
        // newer sb_secret_ keys are sent as apikey only.
        ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
        Range: `${from}-${from + page - 1}`,
      },
    });
    if (!res.ok) throw new Error(`${table}: ${res.status} ${await res.text()}`);
    const batch = await res.json();
    rows.push(...batch);
    if (batch.length < page) return rows;
  }
}

const sql = (value) =>
  value === null || value === undefined
    ? "NULL"
    : typeof value === "number"
      ? String(value)
      : typeof value === "boolean"
        ? (value ? "1" : "0")
        : `'${String(value).replace(/'/g, "''")}'`;

const insert = (table, row) =>
  `INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(sql).join(", ")});`;

const iso = (value) => (value ? new Date(value).toISOString() : new Date().toISOString());
const out = [];
const warn = (msg) => console.error(`warning: ${msg}`);

const [shipments, customers, receivers, references, boxes] = await Promise.all(
  ["shipments", "customers", "receivers", "references", "boxes"].map(fetchAll),
);

const shipmentIds = new Set();
for (const s of shipments) {
  if (!["toronto", "lagos"].includes(s.from) || !["toronto", "lagos"].includes(s.to)) {
    warn(`shipment ${s.id} has an unknown route ${s.from} → ${s.to}; skipped`);
    continue;
  }
  shipmentIds.add(s.id);
  out.push(
    insert("shipments", {
      id: s.id,
      created_at: iso(s.created_at),
      last_updated: iso(s.last_updated ?? s.created_at),
      origin: s.from,
      destination: s.to,
      method: s.method === "ocean" ? "ocean" : "air",
      packages: s.packages ?? 0,
      status: Math.min(4, Math.max(0, s.status ?? 0)),
    }),
  );
}

const customerIds = new Set();
const phones = new Set();
for (const c of customers) {
  if (!c.phone || phones.has(c.phone)) {
    warn(`customer ${c.id} has a missing or duplicate phone; skipped`);
    continue;
  }
  phones.add(c.phone);
  customerIds.add(c.id);
  out.push(
    insert("customers", {
      id: c.id,
      created_at: iso(c.created_at),
      name: c.name ?? "",
      phone: c.phone,
      email: c.email ?? "",
      address: c.address ?? "",
    }),
  );
}

const receiverIds = new Set();
for (const r of receivers) {
  receiverIds.add(r.id);
  out.push(insert("receivers", { id: r.id, created_at: iso(r.created_at), name: r.name ?? "", phone: r.phone ?? "", email: "" }));
}

const orderIds = new Set();
for (const o of references) {
  if (!shipmentIds.has(o.shipment) || !customerIds.has(o.sender)) {
    warn(`order ${o.id} points at a missing shipment or sender; skipped`);
    continue;
  }
  orderIds.add(o.id);
  out.push(
    insert("orders", {
      id: o.id,
      created_at: iso(o.created_at),
      shipment_id: o.shipment,
      sender_id: o.sender,
      receiver_id: receiverIds.has(o.receiver) ? o.receiver : null,
      description: o.description ?? "",
      notes: o.notes ?? "",
      packages: o.packages ?? 0,
      total_weight: o.total_weight ?? 0,
      small: o.small ?? 0,
      large: o.large ?? 0,
      paid: !!o.paid,
      received: !!o.received,
      shipping: Math.round(o.shipping ?? 0),
      clearance: Math.round(o.clearance ?? 0),
    }),
  );
}

for (const b of boxes) {
  if (!orderIds.has(b.reference)) continue;
  out.push(
    insert("boxes", {
      id: b.id,
      created_at: iso(b.created_at),
      order_id: b.reference,
      number: b.number,
      length: b.length ?? 0,
      width: b.width ?? 0,
      height: b.height ?? 0,
      weight: b.weight ?? 0,
    }),
  );
}

console.log(out.join("\n"));
console.error(
  `exported ${shipmentIds.size} shipments, ${customerIds.size} customers, ${receiverIds.size} receivers, ${orderIds.size} orders, ${boxes.length} boxes`,
);

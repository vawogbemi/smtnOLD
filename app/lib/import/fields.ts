// Shared by the parser (server) and the column picker (browser).

export const FIELDS = {
  senderName: { label: "Sender name", aliases: ["sender", "sender name", "shipper", "shipper name", "from", "customer", "customer name", "client"] },
  senderPhone: { label: "Sender phone", aliases: ["sender phone", "shipper phone", "customer phone", "client phone", "phone", "phone number", "tel", "telephone", "mobile"] },
  senderEmail: { label: "Sender email", aliases: ["sender email", "customer email", "email", "e-mail"] },
  receiverName: { label: "Receiver name", aliases: ["receiver", "receiver name", "recipient", "recipient name", "consignee", "consignee name", "to", "beneficiary"] },
  receiverPhone: { label: "Receiver phone", aliases: ["receiver phone", "recipient phone", "consignee phone", "receiver tel", "receiver mobile"] },
  description: { label: "Contents", aliases: ["description", "contents", "content", "items", "goods", "item", "items description"] },
  boxes: { label: "Number of boxes", aliases: ["boxes", "no of boxes", "number of boxes", "qty", "quantity", "pieces", "pcs", "packages", "box"] },
  boxDetails: { label: "Box dimensions and weight", aliases: ["box details", "box dimensions and weight", "box sizes and weight"] },
  weight: { label: "Weight (kg)", aliases: ["weight", "weight kg", "kg", "total weight", "gross weight", "wt"] },
  shipping: { label: "Shipping charge", aliases: ["shipping", "shipping cost", "total", "total amount"] },
  notes: { label: "Notes", aliases: ["notes", "note", "remarks", "comment", "comments"] },
  paid: { label: "Paid", aliases: ["paid", "payment", "payment status", "status"] },
} as const;

export type ImportField = keyof typeof FIELDS;

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Best guess at which column holds which field, from the header text. */
export function guessMapping(headers: string[]) {
  const mapping: Record<number, ImportField | ""> = {};
  const taken = new Set<ImportField>();
  const normalized = headers.map(normalize);

  // Exact alias matches first, then partial ones, so "receiver phone" wins
  // over the generic "phone".
  for (const pass of ["exact", "partial"] as const) {
    normalized.forEach((header, i) => {
      if (mapping[i] || !header) return;
      for (const [field, { aliases }] of Object.entries(FIELDS) as [ImportField, { aliases: readonly string[] }][]) {
        if (taken.has(field)) continue;
        const hit =
          pass === "exact"
            ? aliases.includes(header)
            : aliases.some((alias) => alias.length > 3 && header.includes(alias));
        if (hit) {
          mapping[i] = field;
          taken.add(field);
          return;
        }
      }
    });
  }
  headers.forEach((_, i) => {
    mapping[i] ??= "";
  });
  return mapping;
}

/** Pulls a phone in +<country> form out of messy text, assuming Nigeria or Canada. */
export function cleanPhone(value: string, fallbackCountry: "+1" | "+234") {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (digits.startsWith("234") && digits.length >= 12) return `+${digits}`;
  if (digits.startsWith("1") && digits.length === 11) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `+234${digits.slice(1)}`;
  if (digits.length === 10) return `${fallbackCountry}${digits}`;
  return digits ? `${fallbackCountry}${digits.replace(/^0+/, "")}` : "";
}

export function cleanNumber(value: string) {
  const match = value.replace(/,/g, "").match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

export function cleanPaid(value: string) {
  return /^(y|yes|paid|true|1|✓|✔)$/i.test(value.trim());
}

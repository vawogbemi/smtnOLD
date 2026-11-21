import { isEmail, isPhone } from "./format";
import { chargeableWeight } from "./pricing";
import type { BoxInput, City, Method, NewOrderInput } from "./types";

const CITIES: City[] = ["toronto", "lagos"];
const METHODS: Method[] = ["air", "ocean"];

const str = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const num = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : NaN;
};

export type OrderErrors = Partial<Record<string, string>>;

/** Validates an order from the form or an import row. */
export function validateOrder(raw: Record<string, unknown>): { input?: NewOrderInput; errors: OrderErrors } {
  const errors: OrderErrors = {};
  const from = str(raw.from) as City;
  const to = str(raw.to) as City;
  const method = str(raw.method) as Method;
  if (!CITIES.includes(from) || !CITIES.includes(to) || from === to) errors.route = "Pick two different cities.";
  if (!METHODS.includes(method)) errors.method = "Pick air or ocean.";
  if (method === "ocean" && from !== "toronto") errors.method = "Barrels only ship from Toronto.";

  const sender = (raw.sender ?? {}) as Record<string, unknown>;
  const receiver = (raw.receiver ?? {}) as Record<string, unknown>;
  const senderName = str(sender.name, 120);
  const senderPhone = str(sender.phone, 20);
  const senderEmail = str(sender.email, 200).toLowerCase();
  const receiverName = str(receiver.name, 120);
  const receiverPhone = str(receiver.phone, 20);
  const receiverEmail = str(receiver.email, 200).toLowerCase();

  if (!isPhone(senderPhone)) errors.senderPhone = "Enter the sender's full phone number.";
  if (senderName.length < 2) errors.senderName = "Enter the sender's name.";
  if (senderEmail && !isEmail(senderEmail)) errors.senderEmail = "That email doesn't look right.";
  if (receiverName.length < 2) errors.receiverName = "Enter the receiver's name.";
  if (!isPhone(receiverPhone)) errors.receiverPhone = "Enter the receiver's full phone number.";
  if (receiverEmail && !isEmail(receiverEmail)) errors.receiverEmail = "That email doesn't look right.";

  const description = str(raw.description, 300);
  if (description.length < 2) errors.description = "Say what's inside.";

  const boxes: BoxInput[] = Array.isArray(raw.boxes)
    ? (raw.boxes as Record<string, unknown>[]).slice(0, 200).map((b) => ({
        length: num(b.length) || 0,
        width: num(b.width) || 0,
        height: num(b.height) || 0,
        weight: num(b.weight) || 0,
      }))
    : [];
  const small = Math.max(0, Math.floor(num(raw.small) || 0));
  const large = Math.max(0, Math.floor(num(raw.large) || 0));

  if (method === "air") {
    if (boxes.length === 0) errors.boxes = "Add at least one box.";
    else if (boxes.some((b) => b.weight <= 0 && (b.length <= 0 || b.width <= 0 || b.height <= 0))) {
      errors.boxes = "Every box needs a weight or all three measurements.";
    }
  } else if (small + large === 0) errors.barrels = "Add at least one barrel.";

  const shipping = Math.round(num(raw.shipping));
  const clearance = Math.round(num(raw.clearance) || 0);
  if (!(shipping >= 0)) errors.shipping = "Enter the shipping price.";
  if (!(clearance >= 0)) errors.clearance = "Clearance can't be negative.";

  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    input: {
      from,
      to,
      method,
      sender: { name: senderName, phone: senderPhone, email: senderEmail },
      receiver: { name: receiverName, phone: receiverPhone, email: receiverEmail },
      description,
      notes: str(raw.notes, 1000),
      boxes: method === "air" ? boxes : [],
      small: method === "ocean" ? small : 0,
      large: method === "ocean" ? large : 0,
      totalWeight: method === "air" ? boxes.reduce((sum, b) => sum + chargeableWeight(b), 0) : 0,
      shipping,
      clearance,
      paid: raw.paid === true || raw.paid === "true",
    },
  };
}

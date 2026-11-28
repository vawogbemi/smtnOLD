import type { City, Method, ShipmentStatus } from "./types";

export const CITY: Record<City, { name: string; code: string; office: string }> = {
  toronto: { name: "Toronto", code: "YYZ", office: "Mississauga office" },
  lagos: { name: "Lagos", code: "LOS", office: "Lagos office" },
};

export const METHOD: Record<Method, string> = {
  air: "Air cargo",
  ocean: "Ocean barrels",
};

export const STATUSES: {
  value: ShipmentStatus;
  label: string;
  staffLabel: string;
  description: (to: City) => string;
}[] = [
  {
    value: 0,
    label: "Received",
    staffLabel: "Open",
    description: () => "Dropped off and labelled at our office.",
  },
  {
    value: 1,
    label: "Shipment closed",
    staffLabel: "Closed",
    description: () => "Packed and booked. No more packages join this shipment.",
  },
  {
    value: 2,
    label: "In transit",
    staffLabel: "In transit",
    description: (to) => `On its way to ${CITY[to].name}.`,
  },
  {
    value: 3,
    label: "Arrived",
    staffLabel: "Arrived",
    description: (to) => `Landed in ${CITY[to].name} and being sorted.`,
  },
  {
    value: 4,
    label: "Ready for pickup",
    staffLabel: "Ready for pickup",
    description: (to) => `Waiting at our ${CITY[to].name} office.`,
  },
];

export function statusLabel(status: number, staff = false) {
  const entry = STATUSES.find((s) => s.value === status);
  if (!entry) return "Unknown";
  return staff ? entry.staffLabel : entry.label;
}

export function statusColor(status: number) {
  return ["gray", "dark", "smtn", "blue", "green"][status] ?? "gray";
}

export function formatDate(iso: string | null | undefined, withTime = false) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
    timeZone: "America/Toronto",
  });
}

export function referenceCode(id: number) {
  return String(id).padStart(5, "0");
}

export function firstName(name: string | null | undefined) {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

export function boxRange(numbers: number[]) {
  if (numbers.length === 0) return "";
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted.length === 1
    ? String(sorted[0])
    : `${sorted[0]}–${sorted[sorted.length - 1]}`;
}

/** Normalises a typed number to +<country><digits>. */
export function normalizePhone(country: string, local: string) {
  const digits = local.replace(/\D/g, "").replace(/^0+/, "");
  return digits ? `${country}${digits}` : "";
}

/** Groups digits for reading: +234 803 123 4567, +1 416 555 0188. Others as stored. */
export function formatPhone(phone: string) {
  const ng = phone.match(/^\+234(\d{3})(\d{3})(\d{4})$/);
  if (ng) return `+234 ${ng[1]} ${ng[2]} ${ng[3]}`;
  const na = phone.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  if (na) return `+1 ${na[1]} ${na[2]} ${na[3]}`;
  return phone;
}

export function isPhone(value: string) {
  return /^\+\d{8,15}$/.test(value);
}

export function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Old records sometimes have the name and phone swapped, or no name at all. */
export function needsFixing(c: { name: string; phone: string }) {
  return !isPhone(c.phone) || !/\p{L}/u.test(c.name);
}

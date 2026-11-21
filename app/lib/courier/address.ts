import type { City } from "../types";
import type { CourierAddress, Parcel } from "./types";

export const COUNTRY: Record<City, string> = { toronto: "CA", lagos: "NG" };

/** Where couriers pick up from: our office in each city. Matches OFFICES in components/site.tsx. */
export const OFFICE_ADDRESS: Record<City, CourierAddress> = {
  toronto: {
    name: "SMTN Cargo",
    phone: "+14167409716",
    email: "info@smtninternational.com",
    street1: "7490 Bath Road",
    street2: "",
    city: "Mississauga",
    state: "ON",
    zip: "L4T 1L2",
    country: "CA",
  },
  lagos: {
    name: "SMTN Cargo",
    phone: "+2349078637172",
    email: "info@smtninternational.com",
    street1: "Pen Cinema, 59 Primatek Plaza, Iju Road",
    street2: "",
    city: "Agege",
    state: "Lagos",
    zip: "",
    country: "NG",
  },
};

const PROVINCES: Record<string, string> = {
  ontario: "ON",
  quebec: "QC",
  "british columbia": "BC",
  alberta: "AB",
  manitoba: "MB",
  saskatchewan: "SK",
  "nova scotia": "NS",
  "new brunswick": "NB",
  "newfoundland and labrador": "NL",
  "prince edward island": "PE",
};
const PROVINCE_CODES = new Set(Object.values(PROVINCES));

const POSTAL = /\b([A-Z]\d[A-Z])\s?(\d[A-Z]\d)\b/i;

/**
 * Best guess at a structured address from what the customer typed on their tracking page, e.g.
 * "12 King St W, Apt 4, Toronto, ON M5H 1A1" or "14 Admiralty Way, Lekki Phase 1, Lagos".
 * Staff check and correct it before getting quotes.
 */
export function parseAddress(text: string, city: City): Omit<CourierAddress, "name" | "phone" | "email"> {
  const country = COUNTRY[city];
  let rest = text.replace(/\s*\n\s*/g, ", ").replace(/\s+/g, " ").trim();
  let zip = "";
  let state = city === "lagos" ? "Lagos" : "ON";

  if (city === "toronto") {
    const postal = rest.match(POSTAL);
    if (postal) {
      zip = `${postal[1]} ${postal[2]}`.toUpperCase();
      rest = rest.replace(postal[0], "");
    }
    rest = rest.replace(/\b(canada)\b/i, "");
    const parts = split(rest);
    const last = parts.at(-1) ?? "";
    // "Toronto ON", "ON", "Toronto Ontario"
    for (const [word, code] of [...Object.entries(PROVINCES), ...[...PROVINCE_CODES].map((c) => [c, c])]) {
      const match = last.match(new RegExp(`(?:^|\\s)${word}$`, "i"));
      if (!match) continue;
      state = code;
      const left = last.slice(0, match.index).trim();
      if (left) parts[parts.length - 1] = left;
      else parts.pop();
      break;
    }
    return finish(parts, "Toronto", state, zip, country);
  }

  const parts = split(rest.replace(/\b(nigeria)\b/i, "").replace(/\b(lagos state)\b/i, "Lagos"));
  return finish(parts, "Lagos", state, zip, country);
}

function split(text: string) {
  return text
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
}

function finish(parts: string[], defaultCity: string, state: string, zip: string, country: string) {
  // The last part is the city when there are at least two parts: "12 King St W, Toronto".
  const city = parts.length >= 2 ? parts.pop()! : defaultCity;
  const [street1 = "", ...more] = parts;
  return { street1, street2: more.join(", "), city, state, zip, country };
}

/** Boxes with no size or weight can't be quoted. */
export function parcelProblems(parcels: Parcel[]) {
  if (parcels.length === 0) return "This order has no boxes. Add its boxes on the order first.";
  const bad = parcels.findIndex((p) => !(p.length > 0 && p.width > 0 && p.height > 0 && p.weight > 0));
  if (bad >= 0) return `Box ${bad + 1} has no size or weight. Fill it in on the order first.`;
  return null;
}

export const KG_TO_OZ = 35.27396;
export const KG_TO_LB = 2.2046226;
export const IN_TO_CM = 2.54;

import { quoteAir, quoteOcean } from "../pricing";
import type { City, Method } from "../types";
import { cleanNumber, cleanPaid, cleanPhone, type ImportField } from "./fields";

export interface ImportSettings {
  from: City;
  to: City;
  method: Method;
}

/** Turns one manifest row into the same shape the order form submits. */
export function rowToOrder(
  row: string[],
  mapping: Record<number, ImportField | "">,
  settings: ImportSettings,
) {
  const get = (field: ImportField) => {
    const index = Object.entries(mapping).find(([, f]) => f === field)?.[0];
    return index === undefined ? "" : (row[Number(index)] ?? "").trim();
  };
  const senderCountry = settings.from === "lagos" ? "+234" : "+1";
  const receiverCountry = settings.to === "lagos" ? "+234" : "+1";

  const count = Math.max(1, Math.round(cleanNumber(get("boxes")) || 1));
  const weight = cleanNumber(get("weight"));
  const air = settings.method === "air";
  const perBox = air && weight > 0 ? Math.ceil((weight / count) * 10) / 10 : 0;
  const boxes = air ? Array.from({ length: count }, () => ({ length: 0, width: 0, height: 0, weight: perBox })) : [];
  const quote = air
    ? quoteAir(settings.from, settings.to, Math.ceil(weight))
    : quoteOcean(settings.from, settings.to, 0, count);

  return {
    from: settings.from,
    to: settings.to,
    method: settings.method,
    sender: {
      name: get("senderName"),
      phone: cleanPhone(get("senderPhone"), senderCountry),
      email: get("senderEmail").toLowerCase(),
    },
    receiver: {
      name: get("receiverName"),
      phone: cleanPhone(get("receiverPhone"), receiverCountry),
      email: "",
    },
    description: get("description") || "Goods (see manifest)",
    notes: get("notes"),
    boxes,
    small: 0,
    large: air ? 0 : count,
    shipping: quote.shipping,
    clearance: quote.clearance,
    paid: cleanPaid(get("paid")),
  };
}

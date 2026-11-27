// Which 4 × 6 labels an order needs, and whether each has been printed.
// Shared by the label PDF (browser) and the print log (server).

import { METHOD } from "./format";
import type { Box, LabelPrint, Method, Order } from "./types";

export interface Label {
  orderId: number;
  /** Box number, or the piece's position in the order when it has no box rows. */
  number: number;
  /** "BOX" labels show the box number; "PIECE" labels show "2/3". */
  kind: "box" | "piece";
  /** The big number printed on the label. */
  display: string;
  /** Small line next to it: weight and size, or the shipping method. */
  detail: string;
}

export interface LabelWithPrints extends Label {
  /** How many times it has been printed; 0 means never. */
  times: number;
  lastPrintedAt: string | null;
}

/** One label per box; orders without box rows get one per package. */
export function labelsForOrder(order: Order, method: Method, boxes: Box[]): Label[] {
  const own = boxes.filter((b) => b.orderId === order.id).sort((a, b) => a.number - b.number);
  if (own.length) {
    return own.map((b) => ({
      orderId: order.id,
      number: b.number,
      kind: "box",
      display: String(b.number),
      detail: `${b.weight} kg · ${b.length}×${b.width}×${b.height} in`,
    }));
  }
  const total = Math.max(order.packages, 1);
  return Array.from({ length: total }, (_, i) => ({
    orderId: order.id,
    number: i + 1,
    kind: "piece",
    display: `${i + 1}/${total}`,
    detail: METHOD[method],
  }));
}

/** Every label in a shipment, in order then box order. */
export function labelsForShipment(orders: Order[], method: Method, boxes: Box[]): Label[] {
  return orders.flatMap((o) => labelsForOrder(o, method, boxes));
}

export const labelKey = (label: { orderId: number; number: number }) => `${label.orderId}:${label.number}`;

export function withPrints(labels: Label[], prints: LabelPrint[]): LabelWithPrints[] {
  const byKey = new Map(prints.map((p) => [labelKey(p), p]));
  return labels.map((l) => {
    const p = byKey.get(labelKey(l));
    return { ...l, times: p?.times ?? 0, lastPrintedAt: p?.lastPrintedAt ?? null };
  });
}

/**
 * Keeps only the "orderId:number" keys that name a real label, once each, so a
 * tampered or stale form can't log prints for labels that don't exist.
 */
export function validLabelKeys(keys: string[], labels: Label[]): { orderId: number; number: number }[] {
  const known = new Map(labels.map((l) => [labelKey(l), l]));
  const seen = new Set<string>();
  const out: { orderId: number; number: number }[] = [];
  for (const key of keys) {
    const label = known.get(key);
    if (!label || seen.has(key)) continue;
    seen.add(key);
    out.push({ orderId: label.orderId, number: label.number });
  }
  return out;
}

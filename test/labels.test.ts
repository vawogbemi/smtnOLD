import { describe, expect, it } from "vitest";
import { labelKey, labelsForOrder, labelsForShipment, validLabelKeys, withPrints } from "~/lib/labels";
import type { Box, Order } from "~/lib/types";

const order = (id: number, packages: number): Order => ({
  id,
  createdAt: "2026-11-01T00:00:00Z",
  shipmentId: 1,
  description: "Clothes",
  notes: "",
  packages,
  totalWeight: 0,
  small: 0,
  large: 0,
  paid: false,
  received: false,
  shipping: 0,
  clearance: 0,
  sender: null,
  receiver: null,
});

const box = (orderId: number, number: number): Box => ({
  id: orderId * 100 + number,
  orderId,
  number,
  length: 18,
  width: 18,
  height: 16,
  weight: 12,
});

describe("labels", () => {
  it("makes one label per box, using the shipment's running box numbers", () => {
    const labels = labelsForOrder(order(7, 2), "air", [box(7, 5), box(7, 4), box(8, 6)]);
    expect(labels.map((l) => [l.kind, l.number, l.display])).toEqual([
      ["box", 4, "4"],
      ["box", 5, "5"],
    ]);
    expect(labels[0].detail).toBe("12 kg · 18×18×16 in");
  });

  it("falls back to one piece per package when an order has no boxes", () => {
    const labels = labelsForOrder(order(9, 3), "ocean", []);
    expect(labels.map((l) => [l.kind, l.number, l.display])).toEqual([
      ["piece", 1, "1/3"],
      ["piece", 2, "2/3"],
      ["piece", 3, "3/3"],
    ]);
    expect(labelsForOrder(order(10, 0), "ocean", []).map((l) => l.display)).toEqual(["1/1"]);
  });

  it("lists a shipment's labels order by order", () => {
    const labels = labelsForShipment([order(1, 1), order(2, 2)], "air", [box(1, 1), box(2, 2), box(2, 3)]);
    expect(labels.map(labelKey)).toEqual(["1:1", "2:2", "2:3"]);
  });

  it("attaches print counts, treating labels with no record as never printed", () => {
    const labels = withPrints(labelsForOrder(order(1, 2), "air", [box(1, 1), box(1, 2)]), [
      { orderId: 1, number: 2, times: 3, firstPrintedAt: "2026-11-20T10:00:00Z", lastPrintedAt: "2026-11-27T10:00:00Z" },
    ]);
    expect(labels.map((l) => [l.number, l.times, l.lastPrintedAt])).toEqual([
      [1, 0, null],
      [2, 3, "2026-11-27T10:00:00Z"],
    ]);
  });

  it("only logs prints for real labels, once each", () => {
    const labels = labelsForShipment([order(1, 1)], "air", [box(1, 1)]);
    expect(validLabelKeys(["1:1", "1:1", "1:2", "99:1", "junk"], labels)).toEqual([{ orderId: 1, number: 1 }]);
  });
});

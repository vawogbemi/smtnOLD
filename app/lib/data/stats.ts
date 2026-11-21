import { shippingCurrency, clearanceCurrency } from "../pricing";
import type { DashboardStats, Order, Shipment, ShipmentStatus } from "../types";

/** Shared by both stores so the numbers mean the same thing everywhere. */
export function computeStats(shipments: Shipment[], orders: Order[]): DashboardStats {
  const byId = new Map(shipments.map((s) => [s.id, s]));
  const pipeline = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 } as Record<ShipmentStatus, number>;
  for (const s of shipments) pipeline[s.status] += 1;

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const unpaid = { cad: 0, ngn: 0, count: 0 };
  let awaitingPickup = 0;
  for (const order of orders) {
    const shipment = byId.get(order.shipmentId);
    if (!shipment) continue;
    if (!order.paid) {
      unpaid.count += 1;
      const add = (currency: "CAD" | "NGN", amount: number) => {
        if (currency === "CAD") unpaid.cad += amount;
        else unpaid.ngn += amount;
      };
      add(shippingCurrency(shipment.from), order.shipping);
      add(clearanceCurrency(shipment.to), order.clearance);
    }
    if (shipment.status >= 3 && !order.received) awaitingPickup += 1;
  }

  return {
    openShipments: shipments.filter((s) => s.status < 3).length,
    inTransitPackages: shipments
      .filter((s) => s.status === 2)
      .reduce((sum, s) => sum + s.packages, 0),
    awaitingPickup,
    ordersThisMonth: orders.filter((o) => new Date(o.createdAt) >= monthStart).length,
    unpaid,
    pipeline,
  };
}

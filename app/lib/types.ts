export type City = "toronto" | "lagos";
export type Method = "air" | "ocean";

/** 0 Created · 1 Confirmed · 2 In transit · 3 Arrived · 4 Ready for pickup */
export type ShipmentStatus = 0 | 1 | 2 | 3 | 4;

export interface Shipment {
  id: number;
  createdAt: string;
  lastUpdated: string;
  from: City;
  to: City;
  method: Method;
  packages: number;
  status: ShipmentStatus;
}

export interface Customer {
  id: number;
  createdAt: string;
  name: string;
  phone: string;
  email: string;
}

export interface Receiver {
  id: number;
  name: string;
  phone: string;
  email: string;
}

export interface Box {
  id: number;
  number: number;
  orderId: number;
  length: number;
  width: number;
  height: number;
  weight: number;
}

/** A label that has been printed at least once (see app/lib/labels.ts). */
export interface LabelPrint {
  orderId: number;
  number: number;
  times: number;
  firstPrintedAt: string;
  lastPrintedAt: string;
}

/** An order is a row in the `references` table: one sender's consignment. */
export interface Order {
  id: number;
  createdAt: string;
  shipmentId: number;
  description: string;
  notes: string;
  packages: number;
  totalWeight: number;
  small: number;
  large: number;
  paid: boolean;
  received: boolean;
  shipping: number;
  clearance: number;
  sender: Customer | null;
  receiver: Receiver | null;
}

export interface OrderWithShipment extends Order {
  shipment: Shipment | null;
}

export interface CustomerSummary extends Customer {
  orders: number;
  unpaid: number;
  lastOrderAt: string | null;
}

export interface BoxInput {
  length: number;
  width: number;
  height: number;
  weight: number;
}

export interface NewOrderInput {
  from: City;
  to: City;
  method: Method;
  sender: { name: string; phone: string; email: string };
  receiver: { name: string; phone: string; email: string };
  description: string;
  notes: string;
  boxes: BoxInput[];
  small: number;
  large: number;
  totalWeight: number;
  shipping: number;
  clearance: number;
  paid: boolean;
}

export interface OrderPatch {
  description: string;
  notes: string;
  shipping: number;
  clearance: number;
}

/** What anyone holding a reference number may see. No phone numbers. */
export interface PublicTracking {
  id: number;
  createdAt: string;
  status: ShipmentStatus;
  lastUpdated: string;
  from: City;
  to: City;
  method: Method;
  packages: number;
  totalWeight: number;
  small: number;
  large: number;
  paid: boolean;
  received: boolean;
  receiverFirstName: string;
}

export interface PickupPass extends PublicTracking {
  receiverName: string;
  boxNumbers: number[];
  shipping: number;
  clearance: number;
}

export interface DashboardStats {
  openShipments: number;
  inTransitPackages: number;
  awaitingPickup: number;
  ordersThisMonth: number;
  unpaid: { cad: number; ngn: number; count: number };
  pipeline: Record<ShipmentStatus, number>;
}

export interface DeliveryRequest {
  id: number;
  createdAt: string;
  kind: string;
  address: string;
  phone: string;
  notes: string;
  handled: boolean;
  /** Set once staff buy a courier label for it. */
  booking: CourierBooking | null;
}

/** A courier label bought for a delivery request (Shippo or EasyPost). */
export interface CourierBooking {
  provider: string;
  carrier: string;
  service: string;
  trackingNumber: string;
  trackingUrl: string;
  labelUrl: string;
  cost: number;
  currency: string;
  /** The provider's id for the shipment, for refunds and support. */
  ref: string;
  /** Bought with a test/sandbox key: not a real shipment. */
  test: boolean;
  bookedAt: string;
}

/** A delivery request with what staff need to arrange it. */
export interface DeliveryJob extends DeliveryRequest {
  orderId: number;
  receiverName: string;
  receiverPhone: string;
  receiverEmail: string;
  packages: number;
  paid: boolean;
  received: boolean;
  status: ShipmentStatus;
  to: City;
}

export interface EmailRecord {
  id: number;
  createdAt: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  status: "sent" | "held" | "failed";
  error: string;
}

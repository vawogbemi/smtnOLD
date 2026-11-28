import type {
  Box,
  CourierBooking,
  Customer,
  DeliveryJob,
  DeliveryRequest,
  EmailRecord,
  LabelPrint,
  CustomerSummary,
  DashboardStats,
  NewOrderInput,
  Order,
  OrderPatch,
  OrderWithShipment,
  PickupPass,
  PublicTracking,
  Shipment,
} from "../types";

/**
 * Every read and write the app makes. Routes never query the database
 * directly; every query lives in d1.server.ts.
 */
export interface DataStore {
  // Public, by reference number.
  tracking(id: number): Promise<PublicTracking | null>;
  pickupPass(id: number): Promise<PickupPass | null>;

  // Staff.
  stats(): Promise<DashboardStats>;
  listShipments(): Promise<Shipment[]>;
  getShipment(id: number): Promise<Shipment | null>;
  advanceShipment(id: number): Promise<Shipment | null>;
  ordersForShipment(id: number): Promise<Order[]>;
  recentOrders(limit: number): Promise<OrderWithShipment[]>;
  getOrder(id: number): Promise<{ order: OrderWithShipment; boxes: Box[] } | null>;
  boxesForShipment(id: number): Promise<Box[]>;
  /** Labels printed at least once, for one shipment or one order. */
  labelPrints(scope: { shipmentId: number } | { orderId: number }): Promise<LabelPrint[]>;
  /** Adds one print to each label (creating its row on the first print). */
  recordLabelPrints(labels: { orderId: number; number: number }[]): Promise<void>;
  createOrder(input: NewOrderInput): Promise<Order>;
  updateOrder(id: number, patch: OrderPatch): Promise<void>;
  /** Each order has its own receiver record, so this only changes this order. */
  updateReceiver(orderId: number, patch: { name: string; phone: string; email: string }): Promise<void>;
  setPaid(id: number, paid: boolean): Promise<void>;
  setReceived(id: number, received: boolean): Promise<void>;
  deleteOrder(id: number): Promise<void>;
  listCustomers(): Promise<CustomerSummary[]>;
  getCustomer(id: number): Promise<Customer | null>;
  findCustomerByPhone(phone: string): Promise<Customer | null>;
  ordersForCustomer(id: number): Promise<OrderWithShipment[]>;
  updateCustomer(id: number, patch: { name: string; email: string; phone: string }): Promise<"ok" | "phone-taken">;
  addDeliveryRequest(request: Omit<DeliveryRequest, "id" | "createdAt" | "handled" | "booking"> & { orderId: number }): Promise<void>;
  /** Starts a courier booking directly from an order reference, without a customer request. */
  createStaffDelivery(orderId: number, phone: string): Promise<number>;
  deliveryRequests(orderId: number): Promise<DeliveryRequest[]>;
  /** Every delivery request, newest first, open ones before done ones. */
  deliveryJobs(): Promise<DeliveryJob[]>;
  openDeliveryCount(): Promise<number>;
  setDeliveryHandled(id: number, handled: boolean): Promise<void>;
  /** One delivery request with its order's boxes, for booking a courier. */
  deliveryJob(id: number): Promise<{ job: DeliveryJob; boxes: Box[] } | null>;
  /** Saves a bought courier label on the request and marks it done. */
  saveCourierBooking(id: number, booking: Omit<CourierBooking, "bookedAt">): Promise<void>;
  logEmail(entry: { to: string; subject: string; html: string; text: string; status: EmailRecord["status"]; error?: string }): Promise<void>;
  emails(limit: number): Promise<EmailRecord[]>;
  isEmpty(): Promise<boolean>;
}

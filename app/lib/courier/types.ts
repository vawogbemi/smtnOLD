import type { City } from "../types";

/** A street address in the shape carrier APIs want. */
export interface CourierAddress {
  name: string;
  phone: string;
  email: string;
  street1: string;
  street2: string;
  city: string;
  /** Province or state: "ON", "Lagos". */
  state: string;
  zip: string;
  /** ISO 3166 alpha-2: "CA", "NG". */
  country: string;
}

/** One box, in the units the boxes table uses. */
export interface Parcel {
  /** Inches. */
  length: number;
  width: number;
  height: number;
  /** Kilograms. */
  weight: number;
}

export interface Quote {
  provider: ProviderId;
  /**
   * Opaque to the browser: whatever the provider needs to buy this exact rate
   * later (a rate id, or JSON with several ids).
   */
  rateId: string;
  carrier: string;
  service: string;
  amount: number;
  currency: string;
  /** Business days, when the carrier says. */
  days: number | null;
  test: boolean;
}

export interface Booking {
  provider: ProviderId;
  carrier: string;
  service: string;
  trackingNumber: string;
  trackingUrl: string;
  labelUrl: string;
  cost: number;
  currency: string;
  ref: string;
  test: boolean;
}

export type ProviderId = "shippo" | "easypost" | "demo";

export interface QuoteInput {
  from: CourierAddress;
  to: CourierAddress;
  parcels: Parcel[];
  /** Free text: what's in the boxes, for customs-free domestic forms. */
  contents: string;
}

export interface CourierProvider {
  id: ProviderId;
  name: string;
  /** Cities this provider can deliver in. */
  cities: City[];
  /** True with a test/sandbox key. */
  test: boolean;
  quote(input: QuoteInput): Promise<Quote[]>;
  buy(rateId: string, input: QuoteInput): Promise<Booking>;
}

/** A provider refused the request: the message is safe to show staff. */
export class CourierError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CourierError";
  }
}

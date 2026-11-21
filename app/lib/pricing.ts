import type { City, Method } from "./types";

// The one place rates live. The pricing page, the quote calculator and the
// order form all read from here, so they can never disagree again.

export type Currency = "CAD" | "NGN";

interface Tier {
  /** Applies from this chargeable weight (kg) upward. */
  fromKg: number;
  perKg: number;
}

interface ClearanceTier {
  fromKg: number;
  flat?: number;
  perKg?: number;
}

export interface AirLane {
  from: City;
  to: City;
  method: "air";
  currency: Currency;
  tiers: Tier[];
  clearance: ClearanceTier[] | null;
  clearanceCurrency: Currency;
  flatItems?: { name: string; price: number }[];
}

export interface OceanLane {
  from: City;
  to: City;
  method: "ocean";
  currency: Currency;
  barrels: { small: number; large: number };
}

export type Lane = AirLane | OceanLane;

export const LANES: Lane[] = [
  {
    from: "toronto",
    to: "lagos",
    method: "air",
    currency: "CAD",
    tiers: [
      { fromKg: 0, perKg: 20 },
      { fromKg: 5, perKg: 15 },
      { fromKg: 10, perKg: 11 },
    ],
    clearance: null,
    clearanceCurrency: "CAD",
    flatItems: [
      { name: "Phone", price: 30 },
      { name: "Tablet", price: 40 },
      { name: "Laptop", price: 60 },
      { name: "Game console", price: 100 },
    ],
  },
  {
    from: "lagos",
    to: "toronto",
    method: "air",
    currency: "NGN",
    tiers: [
      { fromKg: 0, perKg: 6000 },
      { fromKg: 10, perKg: 5600 },
      { fromKg: 90, perKg: 5500 },
    ],
    clearance: [
      { fromKg: 0, flat: 20 },
      { fromKg: 10, perKg: 2 },
      { fromKg: 90, perKg: 1.5 },
    ],
    clearanceCurrency: "CAD",
  },
  {
    from: "toronto",
    to: "lagos",
    method: "ocean",
    currency: "CAD",
    barrels: { small: 300, large: 380 },
  },
];

export function findLane(from: City, to: City, method: Method) {
  return LANES.find(
    (lane) => lane.from === from && lane.to === to && lane.method === method,
  );
}

/** Inches and kilograms, as used at the counter. */
export const VOLUMETRIC_DIVISOR = 366;

export function volumetricWeight(length: number, width: number, height: number) {
  if (!(length > 0 && width > 0 && height > 0)) return 0;
  return Math.ceil((length * width * height) / VOLUMETRIC_DIVISOR);
}

export function chargeableWeight(box: {
  length: number;
  width: number;
  height: number;
  weight: number;
}) {
  return Math.max(
    Math.ceil(box.weight || 0),
    volumetricWeight(box.length, box.width, box.height),
  );
}

function tierFor<T extends { fromKg: number }>(tiers: T[], kg: number) {
  return [...tiers].reverse().find((tier) => kg >= tier.fromKg) ?? tiers[0];
}

export interface Quote {
  available: boolean;
  currency: Currency;
  shipping: number;
  clearance: number;
  clearanceCurrency: Currency;
  detail: string;
}

export function quoteAir(from: City, to: City, kg: number): Quote {
  const lane = findLane(from, to, "air");
  if (!lane || lane.method !== "air") {
    return {
      available: false,
      currency: "CAD",
      shipping: 0,
      clearance: 0,
      clearanceCurrency: "CAD",
      detail: "",
    };
  }
  const weight = Math.max(0, Math.ceil(kg));
  const tier = tierFor(lane.tiers, weight);
  const clearanceTier = lane.clearance ? tierFor(lane.clearance, weight) : null;
  const clearance = clearanceTier
    ? clearanceTier.flat ?? Math.round(weight * (clearanceTier.perKg ?? 0))
    : 0;
  return {
    available: true,
    currency: lane.currency,
    shipping: weight * tier.perKg,
    clearance,
    clearanceCurrency: lane.clearanceCurrency,
    detail: `${weight} kg × ${formatMoney(tier.perKg, lane.currency)}/kg`,
  };
}

export function quoteOcean(
  from: City,
  to: City,
  small: number,
  large: number,
): Quote {
  const lane = findLane(from, to, "ocean");
  if (!lane || lane.method !== "ocean") {
    return {
      available: false,
      currency: "CAD",
      shipping: 0,
      clearance: 0,
      clearanceCurrency: "CAD",
      detail: "",
    };
  }
  const s = Math.max(0, Math.floor(small));
  const l = Math.max(0, Math.floor(large));
  return {
    available: true,
    currency: lane.currency,
    shipping: s * lane.barrels.small + l * lane.barrels.large,
    clearance: 0,
    clearanceCurrency: lane.currency,
    detail: [
      s && `${s} small × ${formatMoney(lane.barrels.small, lane.currency)}`,
      l && `${l} large × ${formatMoney(lane.barrels.large, lane.currency)}`,
    ]
      .filter(Boolean)
      .join(" + "),
  };
}

/** Shipping is charged in the origin office's currency. */
export function shippingCurrency(from: City): Currency {
  return from === "lagos" ? "NGN" : "CAD";
}

/** Clearance is charged at the destination office. */
export function clearanceCurrency(to: City): Currency {
  return to === "lagos" ? "NGN" : "CAD";
}

export function formatMoney(amount: number, currency: Currency) {
  const symbol = currency === "NGN" ? "₦" : "$";
  const value = Number.isInteger(amount)
    ? amount.toLocaleString("en-US")
    : amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${symbol}${value}`;
}

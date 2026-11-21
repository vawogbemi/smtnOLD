import type { City } from "../types";
import type { CourierProvider, QuoteInput } from "./types";

/**
 * Made-up quotes for local demo mode (DEMO=1 on localhost) when no courier key is set, so the booking flow can be
 * tried without an account. Never used anywhere else.
 */
export function demoProvider(city: City): CourierProvider {
  const currency = city === "lagos" ? "NGN" : "CAD";
  const services =
    city === "lagos"
      ? [
          { carrier: "GIG Logistics", service: "Same day", base: 4500, perKg: 350, days: 1 },
          { carrier: "Kwik", service: "Express bike", base: 3800, perKg: 500, days: 1 },
          { carrier: "DHL Express", service: "Domestic express", base: 9000, perKg: 600, days: 2 },
        ]
      : [
          { carrier: "Canada Post", service: "Expedited Parcel", base: 14.5, perKg: 1.2, days: 2 },
          { carrier: "UPS", service: "Standard", base: 17.9, perKg: 1.1, days: 1 },
          { carrier: "Purolator", service: "Ground", base: 16.2, perKg: 1.3, days: 1 },
        ];
  const kg = (input: QuoteInput) => input.parcels.reduce((sum, p) => sum + p.weight, 0);

  return {
    id: "demo",
    name: "Demo courier",
    cities: [city],
    test: true,
    async quote(input) {
      return services.map((s, i) => ({
        provider: "demo",
        rateId: String(i),
        carrier: s.carrier,
        service: s.service,
        amount: Math.round((s.base + s.perKg * kg(input) * input.parcels.length) * 100) / 100,
        currency,
        days: s.days,
        test: true,
      }));
    },
    async buy(rateId, input) {
      const quotes = await this.quote(input);
      const q = quotes[Number(rateId)];
      if (!q) throw new Error("Unknown demo rate.");
      const tracking = `DEMO${Date.now().toString().slice(-10)}`;
      return {
        provider: "demo",
        carrier: q.carrier,
        service: q.service,
        trackingNumber: tracking,
        trackingUrl: `https://example.com/track/${tracking}`,
        labelUrl: "/logo.png",
        cost: q.amount,
        currency: q.currency,
        ref: tracking,
        test: true,
      };
    },
  };
}

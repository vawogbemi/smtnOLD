import { KG_TO_LB } from "./address";
import { call } from "./http.server";
import { CourierError, type Booking, type CourierAddress, type CourierProvider, type QuoteInput } from "./types";

// Shippo REST API, plain fetch. https://docs.goshippo.com/
// Test tokens (shippo_test_…) buy free sample labels; nothing is picked up.

const API = "https://api.goshippo.com";

interface ShippoRate {
  object_id: string;
  amount: string;
  currency: string;
  provider: string;
  servicelevel: { name: string; token: string };
  estimated_days: number | null;
}

interface ShippoMessage {
  source?: string;
  text?: string;
}

interface ShippoTransaction {
  object_id: string;
  status: "SUCCESS" | "ERROR" | "QUEUED" | "WAITING";
  tracking_number: string;
  tracking_url_provider: string;
  label_url: string;
  messages: ShippoMessage[];
}

const address = (a: CourierAddress) => ({
  name: a.name,
  street1: a.street1,
  street2: a.street2,
  city: a.city,
  state: a.state,
  zip: a.zip,
  country: a.country,
  phone: a.phone,
  email: a.email,
});

export function shippoProvider(key: string, test: boolean): CourierProvider {
  const headers = { authorization: `ShippoToken ${key}` };

  return {
    id: "shippo",
    name: "Shippo",
    cities: ["toronto"],
    test,

    async quote(input: QuoteInput) {
      const body = {
        address_from: address(input.from),
        address_to: address(input.to),
        parcels: input.parcels.map((p) => ({
          length: String(p.length),
          width: String(p.width),
          height: String(p.height),
          distance_unit: "in",
          // Shippo refuses kg with inches, so send pounds.
          weight: String(Math.round(p.weight * KG_TO_LB * 100) / 100),
          mass_unit: "lb",
        })),
        async: false,
      };
      type Shipment = { object_id: string; rates: ShippoRate[]; messages: ShippoMessage[] };
      let shipment = await call<Shipment>("Shippo", `${API}/shipments/`, { headers, body });
      // UPS sometimes answers "Too Many Requests" in test mode; one retry usually gets rates.
      if (shipment.rates.length === 0 && shipment.messages?.some((m) => /too many requests/i.test(m.text ?? ""))) {
        await new Promise((r) => setTimeout(r, 1500));
        shipment = await call<Shipment>("Shippo", `${API}/shipments/`, { headers, body });
      }
      if (shipment.rates.length === 0) {
        console.warn("Shippo gave no rates", JSON.stringify(shipment.messages));
        throw new CourierError(noRatesReason(shipment.messages ?? []));
      }
      return shipment.rates.map((r) => ({
        provider: "shippo" as const,
        rateId: r.object_id,
        carrier: r.provider,
        service: r.servicelevel?.name || r.servicelevel?.token || "",
        amount: Number(r.amount),
        currency: r.currency,
        days: r.estimated_days ?? null,
        test,
      }));
    },

    async buy(rateId): Promise<Booking> {
      // Read the rate back from Shippo, so the saved price and carrier come from them, not the browser.
      const rate = await call<ShippoRate>("Shippo", `${API}/rates/${encodeURIComponent(rateId)}`, { headers });
      const tx = await call<ShippoTransaction>("Shippo", `${API}/transactions/`, {
        headers,
        body: { rate: rateId, label_file_type: "PDF_4x6", async: false },
      });
      if (tx.status !== "SUCCESS") {
        const why = tx.messages?.map((m) => m.text).filter(Boolean).join(" ");
        throw new CourierError(why || `The label wasn't created (${tx.status.toLowerCase()}). Try again.`);
      }

      // Several boxes: Shippo makes one transaction (label) per box on the same rate.
      let labels = [tx.label_url];
      let tracking = [tx.tracking_number];
      const all = await call<{ results: ShippoTransaction[] }>(
        "Shippo",
        `${API}/transactions/?rate=${encodeURIComponent(rateId)}&results=50`,
        { headers },
      ).catch(() => null);
      const pieces = all?.results.filter((t) => t.status === "SUCCESS" && t.label_url) ?? [];
      if (pieces.length > 1) {
        labels = pieces.map((t) => t.label_url);
        tracking = [...new Set(pieces.map((t) => t.tracking_number).filter(Boolean))];
      }

      return {
        provider: "shippo",
        carrier: rate.provider,
        service: rate.servicelevel?.name || rate.servicelevel?.token || "",
        trackingNumber: tracking.join(", "),
        trackingUrl: tx.tracking_url_provider || "",
        labelUrl: labels.join(" "),
        cost: Number(rate.amount),
        currency: rate.currency,
        ref: tx.object_id,
        test,
      };
    },
  };
}

/**
 * Shippo lists a message for every carrier on the account, mostly "doesn't support one or more shipment options"
 * from carriers in other countries. Keep the ones that say something about this shipment.
 */
export function noRatesReason(messages: ShippoMessage[]) {
  const useful = [
    ...new Set(
      messages
        .map((m) => (m.text ?? "").trim())
        .filter(
          (t) =>
            t &&
            !/doesn't support one or more shipment options|out of service area .* from US|outside of the US|mismatch between the endpoints/i.test(
              t,
            ),
        ),
    ),
  ];
  if (useful.some((t) => /too many requests/i.test(t))) return "UPS is busy right now. Try again in a minute.";
  if (useful.length === 0) return "No carrier offered a rate. Check the address and the box sizes.";
  return useful.slice(0, 3).join(" ");
}

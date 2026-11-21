import { KG_TO_OZ } from "./address";
import { call } from "./http.server";
import { CourierError, type Booking, type CourierAddress, type CourierProvider, type QuoteInput } from "./types";

// EasyPost REST API, plain fetch. https://docs.easypost.com/
// Test keys (EZTK…) buy free sample labels; nothing is picked up.
// One Shipment per box: EasyPost Orders would group them, but Orders don't support Canada Post, which is the
// only carrier on the free Wallet plan for Canadian senders. A quote is a carrier+service every box got a rate for.

const API = "https://api.easypost.com/v2";

interface EpRate {
  id: string;
  carrier: string;
  service: string;
  rate: string;
  currency: string;
  delivery_days: number | null;
  est_delivery_days?: number | null;
}

interface EpShipment {
  id: string;
  rates: EpRate[];
  messages?: { carrier?: string; message?: string }[];
  tracking_code?: string;
  postage_label?: { label_url: string; label_pdf_url?: string | null } | null;
  tracker?: { public_url?: string } | null;
  selected_rate?: EpRate | null;
}

/** What the browser sends back to buy: each box's shipment and its rate for the chosen service. */
type RateRef = { id: string; rate: string }[];

const address = (a: CourierAddress) => ({
  name: a.name,
  street1: a.street1,
  street2: a.street2,
  city: a.city,
  state: a.state,
  zip: a.zip,
  country: a.country,
  phone: a.phone,
  email: a.email || undefined,
});

const parcel = (p: QuoteInput["parcels"][number]) => ({
  length: p.length,
  width: p.width,
  height: p.height,
  weight: Math.round(p.weight * KG_TO_OZ * 10) / 10,
});

export function easypostProvider(key: string, test: boolean): CourierProvider {
  const headers = { authorization: `Basic ${btoa(`${key}:`)}` };

  const noRates = (messages: EpShipment["messages"]) => {
    const why = messages?.map((m) => [m.carrier, m.message].filter(Boolean).join(": ")).join(" ");
    return new CourierError(why || "No carrier offered a rate. Check the address, or add a carrier in EasyPost.");
  };

  return {
    id: "easypost",
    name: "EasyPost",
    cities: ["toronto"],
    test,

    async quote(input: QuoteInput) {
      const shipments = await Promise.all(
        input.parcels.map((p) =>
          call<EpShipment>("EasyPost", `${API}/shipments`, {
            headers,
            body: {
              shipment: {
                to_address: address(input.to),
                from_address: address(input.from),
                parcel: parcel(p),
                options: { label_format: "PDF" },
              },
            },
          }),
        ),
      );
      const [first, ...rest] = shipments;
      if (first.rates.length === 0) throw noRates(first.messages);
      const quotes = first.rates.flatMap((r) => {
        const matches = [r, ...rest.map((s) => s.rates.find((x) => x.carrier === r.carrier && x.service === r.service))];
        if (matches.some((m) => !m)) return [];
        const ref: RateRef = shipments.map((s, i) => ({ id: s.id, rate: matches[i]!.id }));
        return [
          {
            provider: "easypost" as const,
            rateId: JSON.stringify(ref),
            carrier: r.carrier,
            service: r.service,
            amount: Math.round(matches.reduce((sum, m) => sum + Number(m!.rate), 0) * 100) / 100,
            currency: r.currency,
            days: r.delivery_days ?? r.est_delivery_days ?? null,
            test,
          },
        ];
      });
      if (quotes.length === 0) throw noRates(shipments.flatMap((s) => s.messages ?? []));
      return quotes;
    },

    async buy(rateId): Promise<Booking> {
      let ref: RateRef;
      try {
        ref = JSON.parse(rateId);
        if (!Array.isArray(ref) || ref.length === 0) throw new Error();
      } catch {
        throw new CourierError("That quote has expired. Get quotes again.");
      }

      // One box at a time, so a failure part-way leaves the bought labels listed in the error.
      const bought: EpShipment[] = [];
      for (const r of ref) {
        try {
          bought.push(
            await call<EpShipment>("EasyPost", `${API}/shipments/${encodeURIComponent(r.id)}/buy`, {
              headers,
              body: { rate: { id: r.rate } },
            }),
          );
        } catch (error) {
          if (bought.length === 0) throw error;
          const done = bought.map((s) => s.tracking_code).join(", ");
          throw new CourierError(
            `Only ${bought.length} of ${ref.length} labels were bought (${done}). Refund or finish them in EasyPost.`,
          );
        }
      }

      const rates = bought.map((s) => s.selected_rate).filter((r): r is EpRate => !!r);
      return {
        provider: "easypost",
        carrier: rates[0]?.carrier ?? "",
        service: rates[0]?.service ?? "",
        trackingNumber: bought.map((s) => s.tracking_code).filter(Boolean).join(", "),
        trackingUrl: bought[0].tracker?.public_url ?? "",
        labelUrl: bought
          .map((s) => s.postage_label?.label_pdf_url || s.postage_label?.label_url)
          .filter(Boolean)
          .join(" "),
        cost: Math.round(rates.reduce((sum, r) => sum + Number(r.rate), 0) * 100) / 100,
        currency: rates[0]?.currency ?? "",
        ref: bought.map((s) => s.id).join(" "),
        test,
      };
    },
  };
}

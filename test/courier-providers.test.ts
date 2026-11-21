import { afterEach, describe, expect, it, vi } from "vitest";
import { OFFICE_ADDRESS } from "~/lib/courier/address";
import { easypostProvider } from "~/lib/courier/easypost.server";
import { noRatesReason, shippoProvider } from "~/lib/courier/shippo.server";
import type { QuoteInput } from "~/lib/courier/types";

const input: QuoteInput = {
  from: OFFICE_ADDRESS.toronto,
  to: { ...OFFICE_ADDRESS.toronto, name: "Ada", street1: "100 Queen St W", city: "Toronto", zip: "M5H 2N2" },
  parcels: [
    { length: 18, width: 14, height: 12, weight: 20 },
    { length: 10, width: 10, height: 10, weight: 5 },
  ],
  contents: "Personal effects",
};

/** Stubs fetch with a handler; returns the calls made. */
function mockFetch(handler: (url: string, body: any) => unknown) {
  const calls: { url: string; body: any; headers: Record<string, string> }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body, headers: init.headers as Record<string, string> });
    const out = handler(url, body);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out), { status: 200 });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("EasyPost", () => {
  it("quotes one shipment per box and only offers services every box got", async () => {
    let n = 0;
    const calls = mockFetch(() => {
      n++;
      return {
        id: `shp_${n}`,
        rates: [
          { id: `rate_cp_${n}`, carrier: "CanadaPost", service: "ExpeditedParcel", rate: n === 1 ? "20.10" : "11.05", currency: "USD", delivery_days: 2 },
          ...(n === 1 ? [{ id: "rate_x", carrier: "CanadaPost", service: "Priority", rate: "40.00", currency: "USD", delivery_days: 1 }] : []),
        ],
      };
    });
    const quotes = await easypostProvider("EZTKabc", true).quote(input);
    expect(calls).toHaveLength(2);
    expect(calls[0].headers.authorization).toBe(`Basic ${btoa("EZTKabc:")}`);
    expect(calls[0].body.shipment.parcel.weight).toBeCloseTo(705.5, 0); // 20 kg in oz
    expect(quotes).toHaveLength(1);
    expect(quotes[0]).toMatchObject({ carrier: "CanadaPost", amount: 31.15, currency: "USD", test: true });
    expect(JSON.parse(quotes[0].rateId)).toEqual([
      { id: "shp_1", rate: "rate_cp_1" },
      { id: "shp_2", rate: "rate_cp_2" },
    ]);
  });

  it("buys each box and joins the labels and tracking numbers", async () => {
    const calls = mockFetch((url) => {
      const id = url.match(/shipments\/(shp_\d)\/buy/)![1];
      return {
        id,
        rates: [],
        tracking_code: `TRK${id}`,
        postage_label: { label_url: `https://x/${id}.png`, label_pdf_url: `https://x/${id}.pdf` },
        tracker: { public_url: `https://track.easypost.com/${id}` },
        selected_rate: { id: "r", carrier: "CanadaPost", service: "ExpeditedParcel", rate: id === "shp_1" ? "20.10" : "11.05", currency: "USD" },
      };
    });
    const booking = await easypostProvider("EZTKabc", true).buy(
      JSON.stringify([
        { id: "shp_1", rate: "rate_1" },
        { id: "shp_2", rate: "rate_2" },
      ]),
      input,
    );
    expect(calls.map((c) => c.body)).toEqual([{ rate: { id: "rate_1" } }, { rate: { id: "rate_2" } }]);
    expect(booking).toMatchObject({
      carrier: "CanadaPost",
      trackingNumber: "TRKshp_1, TRKshp_2",
      labelUrl: "https://x/shp_1.pdf https://x/shp_2.pdf",
      trackingUrl: "https://track.easypost.com/shp_1",
      cost: 31.15,
      test: true,
    });
  });

  it("shows EasyPost's error message", async () => {
    mockFetch(() => new Response(JSON.stringify({ error: { message: "Invalid postal code." } }), { status: 422 }));
    await expect(easypostProvider("EZTKabc", true).quote(input)).rejects.toThrow("Invalid postal code.");
  });
});

describe("Shippo", () => {
  it("quotes all boxes in one shipment", async () => {
    const calls = mockFetch(() => ({
      object_id: "shp",
      messages: [],
      rates: [
        { object_id: "r1", amount: "24.50", currency: "CAD", provider: "UPS", servicelevel: { name: "Standard", token: "ups_standard" }, estimated_days: 1 },
      ],
    }));
    const quotes = await shippoProvider("shippo_test_x", true).quote(input);
    expect(calls[0].headers.authorization).toBe("ShippoToken shippo_test_x");
    expect(calls[0].body.parcels).toHaveLength(2);
    expect(calls[0].body.parcels[0]).toMatchObject({ distance_unit: "in", mass_unit: "lb", weight: "44.09" });
    expect(quotes).toEqual([
      { provider: "shippo", rateId: "r1", carrier: "UPS", service: "Standard", amount: 24.5, currency: "CAD", days: 1, test: true },
    ]);
  });

  it("buys the rate and collects one label per box", async () => {
    mockFetch((url) => {
      if (url.includes("/rates/r1")) return { object_id: "r1", amount: "24.50", currency: "CAD", provider: "UPS", servicelevel: { name: "Standard" } };
      if (url.includes("/transactions/?rate=")) {
        return {
          results: [
            { object_id: "t1", status: "SUCCESS", tracking_number: "1Z1", label_url: "https://l/1.pdf" },
            { object_id: "t2", status: "SUCCESS", tracking_number: "1Z2", label_url: "https://l/2.pdf" },
          ],
        };
      }
      return { object_id: "t1", status: "SUCCESS", tracking_number: "1Z1", tracking_url_provider: "https://ups/1Z1", label_url: "https://l/1.pdf", messages: [] };
    });
    const booking = await shippoProvider("shippo_test_x", true).buy("r1", input);
    expect(booking).toMatchObject({
      carrier: "UPS",
      trackingNumber: "1Z1, 1Z2",
      trackingUrl: "https://ups/1Z1",
      labelUrl: "https://l/1.pdf https://l/2.pdf",
      cost: 24.5,
      currency: "CAD",
      ref: "t1",
    });
  });

  it("reports a failed label", async () => {
    mockFetch((url) =>
      url.includes("/rates/")
        ? { object_id: "r1", amount: "1", currency: "CAD", provider: "UPS", servicelevel: { name: "S" } }
        : { object_id: "t", status: "ERROR", messages: [{ text: "Address not serviceable." }] },
    );
    await expect(shippoProvider("shippo_test_x", true).buy("r1", input)).rejects.toThrow("Address not serviceable.");
  });
});

describe("Shippo no-rate reasons", () => {
  it("drops other-country carrier noise", () => {
    expect(
      noRatesReason([
        { text: "Carrier account shippo_dpd_uk_account doesn't support one or more shipment options" },
        { text: "Shipment origin is out of service area for UPS Master account from US" },
        { text: "Hard: Too Many Requests" },
      ]),
    ).toBe("UPS is busy right now. Try again in a minute.");
    expect(noRatesReason([{ text: "Carrier account x doesn't support one or more shipment options" }])).toMatch(/No carrier/);
    expect(noRatesReason([{ text: "Invalid postal code." }, { text: "Invalid postal code." }])).toBe("Invalid postal code.");
  });
});

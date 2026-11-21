import { cf } from "../context.server";
import { isDemo } from "../env.server";
import type { City } from "../types";
import { demoProvider } from "./demo.server";
import { easypostProvider } from "./easypost.server";
import { shippoProvider } from "./shippo.server";
import type { CourierProvider } from "./types";

/** Each key's test/sandbox prefix. A key without it is a live key that buys real labels. */
const KEYS = {
  shippo: { secrets: ["SHIPPO_API_KEY", "SHIPPO_API_TOKEN"], testPrefix: "shippo_test_", make: shippoProvider },
  easypost: { secrets: ["EASYPOST_API_KEY"], testPrefix: "EZTK", make: easypostProvider },
} as const;

function secret(name: string) {
  const value = (cf.env as unknown as Record<string, unknown>)[name];
  return typeof value === "string" ? value.trim() : "";
}

/**
 * The courier APIs staff can book with for a delivery in this city, from the keys set with
 * `npx wrangler secret put SHIPPO_API_KEY` (or SHIPPO_API_TOKEN) and `EASYPOST_API_KEY`, in .dev.vars locally.
 *
 * Live keys are ignored unless COURIER_LIVE=1, so nobody buys a real label by accident while we're testing.
 */
export function couriersFor(city: City, request: Request) {
  const live = secret("COURIER_LIVE") === "1";
  const providers: CourierProvider[] = [];
  const notes: string[] = [];

  for (const k of Object.values(KEYS)) {
    const key = k.secrets.map(secret).find(Boolean);
    if (!key) continue;
    const test = key.startsWith(k.testPrefix);
    const provider = k.make(key, test);
    if (!provider.cities.includes(city)) continue;
    if (!test && !live) {
      notes.push(
        `${provider.name} is connected with a live key, but live booking is switched off for now (COURIER_LIVE). Arrange this delivery by phone, then mark it done.`,
      );
      continue;
    }
    providers.push(provider);
  }

  if (providers.length === 0 && isDemo(request)) providers.push(demoProvider(city));
  return { providers, notes };
}

export function providerById(city: City, request: Request, id: string) {
  return couriersFor(city, request).providers.find((p) => p.id === id) ?? null;
}

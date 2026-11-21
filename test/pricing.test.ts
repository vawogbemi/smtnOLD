import { describe, expect, it } from "vitest";
import { chargeableWeight, quoteAir, quoteOcean, volumetricWeight } from "~/lib/pricing";

describe("air pricing", () => {
  it("Toronto → Lagos tiers", () => {
    expect(quoteAir("toronto", "lagos", 4).shipping).toBe(80); // 4 × $20
    expect(quoteAir("toronto", "lagos", 5).shipping).toBe(75); // 5 × $15
    expect(quoteAir("toronto", "lagos", 12).shipping).toBe(132); // 12 × $11
    expect(quoteAir("toronto", "lagos", 12).clearance).toBe(0);
  });

  it("Lagos → Toronto tiers and clearance", () => {
    expect(quoteAir("lagos", "toronto", 9)).toMatchObject({ shipping: 54000, clearance: 20, currency: "NGN", clearanceCurrency: "CAD" });
    expect(quoteAir("lagos", "toronto", 10)).toMatchObject({ shipping: 56000, clearance: 20 });
    expect(quoteAir("lagos", "toronto", 90)).toMatchObject({ shipping: 495000, clearance: 135 });
  });

  it("charges the heavier of actual and size weight", () => {
    expect(volumetricWeight(24, 18, 16)).toBe(19); // 6912 / 366 = 18.9 → 19
    expect(chargeableWeight({ length: 24, width: 18, height: 16, weight: 7 })).toBe(19);
    expect(chargeableWeight({ length: 10, width: 10, height: 10, weight: 7 })).toBe(7);
  });
});

describe("ocean pricing", () => {
  it("uses the new barrel prices", () => {
    expect(quoteOcean("toronto", "lagos", 1, 0).shipping).toBe(300);
    expect(quoteOcean("toronto", "lagos", 0, 1).shipping).toBe(380);
    expect(quoteOcean("toronto", "lagos", 2, 1).shipping).toBe(980);
  });

  it("has no barrels from Lagos", () => {
    expect(quoteOcean("lagos", "toronto", 1, 0).available).toBe(false);
  });
});

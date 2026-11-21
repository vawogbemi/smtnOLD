import { describe, expect, it } from "vitest";
import { parcelProblems, parseAddress } from "~/lib/courier/address";

describe("parseAddress", () => {
  it("splits a Toronto address with unit, province and postal code", () => {
    expect(parseAddress("12 King St W, Apt 4, Toronto, ON M5H1A1", "toronto")).toEqual({
      street1: "12 King St W",
      street2: "Apt 4",
      city: "Toronto",
      state: "ON",
      zip: "M5H 1A1",
      country: "CA",
    });
  });

  it("handles 'City ON' in one part, a spelled-out province and new lines", () => {
    expect(parseAddress("55 Bloor St\nToronto Ontario m4w 1a5\nCanada", "toronto")).toMatchObject({
      street1: "55 Bloor St",
      city: "Toronto",
      state: "ON",
      zip: "M4W 1A5",
    });
    expect(parseAddress("3 Main St, Brampton ON L6V 1A1", "toronto")).toMatchObject({
      street1: "3 Main St",
      city: "Brampton",
      state: "ON",
    });
  });

  it("defaults to Toronto, ON when only a street is given", () => {
    expect(parseAddress("100 Queen St", "toronto")).toMatchObject({ street1: "100 Queen St", city: "Toronto", state: "ON", zip: "" });
  });

  it("splits a Lagos address", () => {
    expect(parseAddress("14 Admiralty Way, Lekki Phase 1, Lagos", "lagos")).toEqual({
      street1: "14 Admiralty Way",
      street2: "Lekki Phase 1",
      city: "Lagos",
      state: "Lagos",
      zip: "",
      country: "NG",
    });
    expect(parseAddress("7 Allen Avenue, Ikeja, Lagos State, Nigeria", "lagos")).toMatchObject({
      street1: "7 Allen Avenue",
      street2: "Ikeja",
      city: "Lagos",
    });
  });
});

describe("parcelProblems", () => {
  it("needs at least one box with size and weight", () => {
    expect(parcelProblems([])).toMatch(/no boxes/);
    expect(parcelProblems([{ length: 10, width: 10, height: 10, weight: 0 }])).toMatch(/Box 1/);
    expect(parcelProblems([{ length: 10, width: 10, height: 10, weight: 2 }])).toBeNull();
  });
});

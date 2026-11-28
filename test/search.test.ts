import { describe, expect, it } from "vitest";
import { editDistance, fold, searchOrders, type SearchableOrder } from "~/lib/search";

const order = (
  id: number,
  sender: [string, string],
  receiver: [string, string],
  description: string,
  notes = "",
): SearchableOrder => ({
  id,
  description,
  notes,
  sender: { name: sender[0], phone: sender[1], email: `${sender[0].split(" ")[0].toLowerCase()}@example.com` },
  receiver: { name: receiver[0], phone: receiver[1], email: "" },
});

const orders = [
  order(1425, ["Kelechi Eze", "+14165550188"], ["Emeka Okafor", "+2348060000171"], "Clothes, shoes and toiletries"),
  order(1426, ["Bola Adeyemi", "+2348010000142"], ["Yetunde Bakare", "+2348031234567"], "Laptop and accessories", "Fragile. Keep upright."),
  order(1427, ["Marcus Bell", "+16475550123"], ["Samuel Nwosu Jr", "+2348090000104"], "Foodstuff: ogbono, crayfish, garri"),
  order(1428, ["Adaeze Okafor", "+2348070000136"], ["Chidi Okafor", "+2348040000119"], "Clothes and shoes"),
  order(1500, ["Chloé Dubois", "+15145550142"], ["Ngozi Eze", "+2348020000155"], "Phones (2) and a laptop"),
];

const ids = (query: string, boxes?: Map<number, number[]>) => searchOrders(orders, query, boxes).matches.map((m) => m.order.id);

describe("order search", () => {
  it("shows everything for an empty query", () => {
    expect(ids("  ")).toEqual([1425, 1426, 1427, 1428, 1500]);
  });

  it("finds names by any part, any order, any case", () => {
    expect(ids("adeyemi")).toEqual([1426]);
    expect(ids("ADEY")).toEqual([1426]);
    expect(ids("okafor emeka")).toEqual([1425]);
    expect(ids("okafor")).toEqual([1425, 1428]); // sender or receiver
  });

  it("ignores accents", () => {
    expect(ids("chloe")).toEqual([1500]);
    expect(fold("Chloé  O'Brien-Smith")).toBe("chloe o brien smith");
  });

  it("finds phone numbers however they're typed", () => {
    expect(ids("+234 803 123 4567")).toEqual([1426]);
    expect(ids("08031234567")).toEqual([1426]); // local Nigerian format
    expect(ids("0803-123-4567")).toEqual([1426]);
    expect(ids("002348031234567")).toEqual([1426]);
    expect(ids("(416) 555-0188")).toEqual([1425]);
    expect(ids("4567")).toEqual([1426]); // last digits
  });

  it("finds references with or without zeros or #", () => {
    expect(ids("1426")[0]).toBe(1426);
    expect(ids("01426")[0]).toBe(1426);
    expect(ids("#1426")[0]).toBe(1426);
    expect(ids("142")).toEqual(expect.arrayContaining([1425, 1426, 1427, 1428])); // still typing
  });

  it("puts an exact reference ahead of phones that contain the same digits", () => {
    const withLookalike = [...orders, order(1600, ["Tobi Ade", "+2348021426000"], ["Ife Ade", "+2348000000001"], "Books")];
    expect(searchOrders(withLookalike, "1426").matches.map((m) => m.order.id)).toEqual([1426, 1600]);
  });

  it("searches contents and staff notes", () => {
    expect(ids("laptop")).toEqual([1426, 1500]);
    expect(ids("crayfish")).toEqual([1427]);
    expect(ids("fragile")).toEqual([1426]);
    expect(searchOrders(orders, "fragile").matches[0].fields).toEqual(["note"]);
  });

  it("needs every word to match, across fields", () => {
    expect(ids("bola laptop")).toEqual([1426]);
    expect(ids("bola crayfish")).toEqual([]);
  });

  it("finds an order by one of its box numbers", () => {
    const boxes = new Map([
      [1425, [1]],
      [1426, [2, 3, 4]],
    ]);
    expect(ids("box 3", boxes)).toEqual([1426]);
    expect(ids("B4", boxes)).toEqual([1426]);
    expect(searchOrders(orders, "box 9", boxes)).toMatchObject({ matches: [], box: 9 });
  });

  it("falls back to close matches for typos, and says so", () => {
    const result = searchOrders(orders, "adeyme");
    expect(result.fuzzy).toBe(true);
    expect(result.matches.map((m) => m.order.id)).toEqual([1426]);
    expect(ids("yetunde bakre")).toEqual([1426]);
    expect(ids("samule")).toEqual([1427]);
    expect(ids("kelchi ezz")).toEqual([1425]); // short words get one slip too
    expect(searchOrders(orders, "laptop").fuzzy).toBe(false);
  });

  it("doesn't guess wildly", () => {
    expect(ids("zzzz")).toEqual([]);
    expect(ids("bob")).toEqual([]); // not close to Bola: short words only fuzz against short words
    expect(ids("ab")).toEqual([]);
  });

  it("measures edit distance with swapped letters as one slip", () => {
    expect(editDistance("okafor", "okafro")).toBe(1);
    expect(editDistance("adeyemi", "adeyemi")).toBe(0);
    expect(editDistance("kelechi", "kelchi")).toBe(1);
  });
});

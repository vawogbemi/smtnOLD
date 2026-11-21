import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanPhone, guessMapping } from "~/lib/import/fields";
import { parseManifest } from "~/lib/import/parse.server";
import { rowToOrder } from "~/lib/import/rows";
import { validateOrder } from "~/lib/orders.server";

const fixture = (name: string, type: string) =>
  new File([readFileSync(`test/fixtures/${name}`)], name, { type });

describe("manifest import", () => {
  for (const [name, type] of [
    ["manifest.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["manifest.pdf", "application/pdf"],
    ["manifest.csv", "text/csv"],
  ]) {
    it(`reads the table from ${name}`, async () => {
      const table = await parseManifest(fixture(name, type));
      expect(table.rows).toHaveLength(4);
      const fields = Object.values(table.mapping);
      for (const f of ["senderName", "senderPhone", "receiverName", "receiverPhone", "description", "boxes", "weight", "paid"]) {
        expect(fields, `${name} should find ${f}`).toContain(f);
      }

      const orders = table.rows.map((row) =>
        validateOrder(rowToOrder(row, table.mapping, { from: "toronto", to: "lagos", method: "air" })),
      );
      expect(orders.filter((o) => o.input)).toHaveLength(3);
      const first = orders[0].input!;
      expect(first.sender).toEqual({ name: "Adaeze Okafor", phone: "+14165550142", email: "" });
      expect(first.receiver.phone).toBe("+2348020000155");
      expect(first.boxes).toHaveLength(2);
      expect(first.totalWeight).toBe(24); // 23 kg split over 2 boxes, rounded up per box
      expect(first.paid).toBe(true);
      expect(orders[3].errors.senderPhone).toBeTruthy();
    });
  }

  it("rejects old .doc files with a fix", async () => {
    await expect(parseManifest(new File(["x"], "old.doc"))).rejects.toThrow(/save as \.docx/);
  });
});

describe("column guessing", () => {
  it("prefers the specific phone column over a generic one", () => {
    const mapping = guessMapping(["Shipper", "Phone", "Consignee", "Consignee Phone", "Kg"]);
    expect(mapping).toEqual({ 0: "senderName", 1: "senderPhone", 2: "receiverName", 3: "receiverPhone", 4: "weight" });
  });
});

describe("phone cleanup", () => {
  it.each([
    ["0802 000 0155", "+234", "+2348020000155"],
    ["+234 806 000 0171", "+234", "+2348060000171"],
    ["(647) 555-0178", "+1", "+16475550178"],
    ["1-416-555-0142", "+1", "+14165550142"],
    ["", "+1", ""],
  ] as const)("%s → %s", (input, country, expected) => {
    expect(cleanPhone(input, country)).toBe(expected);
  });
});

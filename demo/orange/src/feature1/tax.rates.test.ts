import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useStore } from "../../test-support/suite";
import { type TaxTable, taxRate } from "./tax";

useStore(112);

// The rates live in a JSON fixture that the suite reads from disk, as many apps do with config.
const table = JSON.parse(
  readFileSync(join(__dirname, "__fixtures__", "tax-rates.json"), "utf8"),
) as TaxTable;

describe("tax rates from the fixture", () => {
  it("has a US rate", () => expect(taxRate(table, "US")).toBe(7));
  it("has a German standard rate", () => expect(taxRate(table, "DE")).toBe(19));
  it("has a German reduced rate", () => expect(taxRate(table, "DE", true)).toBe(7));
  it("covers every seeded country", () => {
    for (const c of ["US", "DE", "IN", "FR", "GB"])
      expect(taxRate(table, c)).toBeGreaterThanOrEqual(0);
  });
  it("throws for unknown countries", () =>
    expect(() => taxRate(table, "ZZ")).toThrow(/no tax rate/));
});

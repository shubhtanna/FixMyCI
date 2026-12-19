import { useStore } from "../../test-support/suite";
import { type TaxTable, taxFor } from "./tax";

useStore(113);

const table: TaxTable = { DE: { standard: 19, reduced: 7 }, US: { standard: 7, reduced: 0 } };

describe("taxFor", () => {
  it("applies the standard rate", () => expect(taxFor(10000, table, "DE")).toBe(1900));
  it("applies the reduced rate", () => expect(taxFor(10000, table, "DE", true)).toBe(700));
  it("rounds to cents", () => expect(taxFor(999, table, "DE")).toBe(190));
  it("can be zero", () => expect(taxFor(10000, table, "US", true)).toBe(0));
  it("is zero on zero", () => expect(taxFor(0, table, "DE")).toBe(0));
});

import { useStore } from "../../test-support/suite";
import { formatMoney } from "./money";

const store = useStore(11);

describe("formatMoney", () => {
  it("formats dollars with two decimals", () => expect(formatMoney(1234)).toBe("$12.34"));
  it("adds thousands separators", () => expect(formatMoney(123456789)).toBe("$1,234,567.89"));
  it("formats negative amounts", () => expect(formatMoney(-505)).toBe("-$5.05"));
  it("uses the currency symbol", () => {
    expect(formatMoney(100, "EUR")).toBe("€1.00");
    expect(formatMoney(100, "INR")).toBe("₹1.00");
  });
  it("formats every seeded price", () => {
    for (const p of store().products.slice(0, 500))
      expect(formatMoney(p.priceCents)).toMatch(/^\$[\d,]+\.\d{2}$/);
  });
});

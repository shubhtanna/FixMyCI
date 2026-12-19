import { useStore } from "../../test-support/suite";
import { addMoney, multiplyMoney, percentOf, toCents } from "./money";

const store = useStore(12);

describe("cent arithmetic", () => {
  it("converts decimals to cents", () => expect(toCents(19.99)).toBe(1999));
  it("rounds half away from zero", () => {
    expect(toCents(0.005)).toBe(1);
    expect(toCents(-0.005)).toBe(-1);
  });
  it("rejects non-finite amounts", () => expect(() => toCents(Number.NaN)).toThrow(RangeError));
  it("adds and multiplies", () => {
    expect(addMoney(100, 250, 5)).toBe(355);
    expect(multiplyMoney(333, 3)).toBe(999);
  });
  it("takes percentages of seeded prices", () => {
    const p = store().products[0];
    expect(percentOf(p?.priceCents ?? 0, 100)).toBe(p?.priceCents);
    expect(percentOf(1000, 7)).toBe(70);
  });
});

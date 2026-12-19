import { useStore } from "../../test-support/suite";
import { MAX_LINE_QUANTITY, validateQuantity } from "./validate";

const store = useStore(15);

describe("validateQuantity", () => {
  it("accepts 1", () => expect(validateQuantity(1)).toBe(1));
  it("accepts the maximum", () => expect(validateQuantity(MAX_LINE_QUANTITY)).toBe(99));
  it("rejects zero", () => expect(() => validateQuantity(0)).toThrow(/positive integer/));
  it("rejects more than the maximum", () =>
    expect(() => validateQuantity(100)).toThrow(/at most 99/));
  it("rejects fractions", () => {
    expect(store().products.length).toBeGreaterThan(0);
    expect(() => validateQuantity(1.5)).toThrow();
  });
});

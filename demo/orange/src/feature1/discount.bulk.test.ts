import { useStore } from "../../test-support/suite";
import { discountAmount } from "./discount";
import { addLine, createOrder } from "./order";

useStore(110);

const bulk = { kind: "bulk" as const, minItems: 10, percent: 5 };
const withQty = (q: number) =>
  addLine(createOrder("c"), { sku: "ORG-0001", quantity: q, unitPriceCents: 1000 });

describe("bulk discounts", () => {
  it("applies at the threshold", () => expect(discountAmount(withQty(10), bulk)).toBe(500));
  it("does not apply below it", () => expect(discountAmount(withQty(9), bulk)).toBe(0));
  it("applies above it", () => expect(discountAmount(withQty(20), bulk)).toBe(1000));
  it("counts items across lines", () => {
    const o = addLine(withQty(6), { sku: "APL-0002", quantity: 4, unitPriceCents: 1000 });
    expect(discountAmount(o, bulk)).toBe(500);
  });
  it("is zero on an empty order", () => expect(discountAmount(createOrder("c"), bulk)).toBe(0));
});

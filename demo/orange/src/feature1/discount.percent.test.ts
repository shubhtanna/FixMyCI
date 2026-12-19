import { useStore } from "../../test-support/suite";
import { discountAmount } from "./discount";
import { addLine, createOrder } from "./order";

useStore(108);

const order = addLine(createOrder("c"), { sku: "ORG-0001", quantity: 2, unitPriceCents: 1000 });

describe("percent discounts", () => {
  it("takes 10%", () => expect(discountAmount(order, { kind: "percent", percent: 10 })).toBe(200));
  it("takes 0%", () => expect(discountAmount(order, { kind: "percent", percent: 0 })).toBe(0));
  it("never exceeds the subtotal", () =>
    expect(discountAmount(order, { kind: "percent", percent: 150 })).toBe(2000));
  it("rounds to whole cents", () =>
    expect(discountAmount(order, { kind: "percent", percent: 33.333 })).toBe(667));
  it("is zero on an empty order", () =>
    expect(discountAmount(createOrder("c"), { kind: "percent", percent: 10 })).toBe(0));
});

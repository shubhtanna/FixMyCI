import { useStore } from "../../test-support/suite";
import { discountAmount } from "./discount";
import { addLine, createOrder } from "./order";

useStore(109);

const order = addLine(createOrder("c"), { sku: "ORG-0001", quantity: 1, unitPriceCents: 1500 });

describe("fixed discounts", () => {
  it("takes the fixed amount", () =>
    expect(discountAmount(order, { kind: "fixed", cents: 500 })).toBe(500));
  it("caps at the subtotal", () =>
    expect(discountAmount(order, { kind: "fixed", cents: 5000 })).toBe(1500));
  it("zero is zero", () => expect(discountAmount(order, { kind: "fixed", cents: 0 })).toBe(0));
  it("is zero on an empty order", () =>
    expect(discountAmount(createOrder("c"), { kind: "fixed", cents: 100 })).toBe(0));
  it("does not change the order", () => {
    discountAmount(order, { kind: "fixed", cents: 100 });
    expect(order.lines[0]?.unitPriceCents).toBe(1500);
  });
});

import { useStore } from "../../test-support/suite";
import { addLine, createOrder } from "./order";
import { shippingCost } from "./shipping";

useStore(115);

const order = (qty: number, price: number) =>
  addLine(createOrder("c"), { sku: "ORG-0001", quantity: qty, unitPriceCents: price });

describe("express shipping", () => {
  it("charges the express base fee", () => expect(shippingCost(order(1, 100), true)).toBe(1500));
  it("adds express per-item fees", () => expect(shippingCost(order(4, 100), true)).toBe(2100));
  it("is never free", () => expect(shippingCost(order(1, 100_000), true)).toBe(1500));
  it("is zero for an empty order", () => expect(shippingCost(createOrder("c"), true)).toBe(0));
  it("costs more than standard", () =>
    expect(shippingCost(order(2, 100), true)).toBeGreaterThan(shippingCost(order(2, 100))));
});

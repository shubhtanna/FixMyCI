import { useStore } from "../../test-support/suite";
import { addLine, createOrder } from "./order";
import { FREE_SHIPPING_THRESHOLD_CENTS, shippingCost } from "./shipping";

useStore(114);

const order = (qty: number, price: number) =>
  addLine(createOrder("c"), { sku: "ORG-0001", quantity: qty, unitPriceCents: price });

describe("standard shipping", () => {
  it("is free for an empty order", () => expect(shippingCost(createOrder("c"))).toBe(0));
  it("charges a base fee for one item", () => expect(shippingCost(order(1, 1000))).toBe(500));
  it("adds per extra item", () => expect(shippingCost(order(3, 1000))).toBe(700));
  it("is free at the threshold", () =>
    expect(shippingCost(order(1, FREE_SHIPPING_THRESHOLD_CENTS))).toBe(0));
  it("is charged just below the threshold", () =>
    expect(shippingCost(order(1, FREE_SHIPPING_THRESHOLD_CENTS - 1))).toBe(500));
});

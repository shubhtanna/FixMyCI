import { useStore } from "../../test-support/suite";
import { addLine, createOrder } from "./order";
import { refundable, splitRefund } from "./refunds";

useStore(120);

const order = addLine(createOrder("c"), { sku: "ORG-0001", quantity: 1, unitPriceCents: 100 });

describe("refund rules", () => {
  it("paid orders are refundable", () =>
    expect(refundable({ ...order, status: "paid" })).toBe(true));
  it("delivered orders are refundable", () =>
    expect(refundable({ ...order, status: "delivered" })).toBe(true));
  it("drafts are not", () => expect(refundable(order)).toBe(false));
  it("shipped orders are not", () =>
    expect(refundable({ ...order, status: "shipped" })).toBe(false));
  it("refusing names the status", () =>
    expect(() => splitRefund({ ...order, status: "cancelled" }, 50)).toThrow(/cancelled/));
});

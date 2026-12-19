import { useStore } from "../../test-support/suite";
import { addLine, createOrder, type Order } from "./order";
import { splitRefund } from "./refunds";

useStore(119);

let paid: Order = addLine(createOrder("c"), { sku: "ORG-0001", quantity: 1, unitPriceCents: 3000 });
paid = addLine(paid, { sku: "APL-0002", quantity: 1, unitPriceCents: 1000 });
paid = { ...paid, status: "paid" };

describe("splitRefund", () => {
  it("splits in proportion", () =>
    expect(splitRefund(paid, 400)).toEqual({ "ORG-0001": 300, "APL-0002": 100 }));
  it("refunds everything", () =>
    expect(splitRefund(paid, 4000)).toEqual({ "ORG-0001": 3000, "APL-0002": 1000 }));
  it("sums to the refund", () => {
    const parts = Object.values(splitRefund(paid, 333));
    expect(parts.reduce((s, p) => s + p, 0)).toBe(333);
  });
  it("rejects a zero refund", () => expect(() => splitRefund(paid, 0)).toThrow(/refund/));
  it("rejects fractional cents", () => expect(() => splitRefund(paid, 1.5)).toThrow());
});

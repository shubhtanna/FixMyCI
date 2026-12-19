import { useStore } from "../../test-support/suite";
import { addLine, createOrder } from "./order";
import { transition } from "./status";

useStore(107);

describe("transition", () => {
  const withLine = () =>
    addLine(createOrder("c"), { sku: "ORG-0001", quantity: 1, unitPriceCents: 100 });
  it("places an order with lines", () =>
    expect(transition(withLine(), "placed").status).toBe("placed"));
  it("refuses to place an empty order", () =>
    expect(() => transition(createOrder("c"), "placed")).toThrow(/empty/));
  it("walks the happy path", () => {
    let o = transition(withLine(), "placed");
    for (const s of ["paid", "shipped", "delivered"] as const) o = transition(o, s);
    expect(o.status).toBe("delivered");
  });
  it("rejects an invalid jump", () =>
    expect(() => transition(withLine(), "delivered")).toThrow(/invalid transition/));
  it("can cancel a draft", () =>
    expect(transition(createOrder("c"), "cancelled").status).toBe("cancelled"));
});

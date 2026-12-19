import { useStore } from "../../test-support/suite";
import { bestDiscount } from "./discount";
import { addLine, createOrder } from "./order";

useStore(111);

const order = addLine(createOrder("c"), { sku: "ORG-0001", quantity: 12, unitPriceCents: 1000 });

describe("bestDiscount", () => {
  it("picks the biggest", () =>
    expect(
      bestDiscount(order, [
        { kind: "percent", percent: 5 },
        { kind: "fixed", cents: 900 },
      ]),
    ).toBe(900));
  it("does not stack", () =>
    expect(
      bestDiscount(order, [
        { kind: "percent", percent: 10 },
        { kind: "percent", percent: 10 },
      ]),
    ).toBe(1200));
  it("is zero with no discounts", () => expect(bestDiscount(order, [])).toBe(0));
  it("considers bulk", () =>
    expect(
      bestDiscount(order, [
        { kind: "bulk", minItems: 10, percent: 20 },
        { kind: "fixed", cents: 100 },
      ]),
    ).toBe(2400));
  it("ignores bulk below threshold", () =>
    expect(bestDiscount(order, [{ kind: "bulk", minItems: 50, percent: 20 }])).toBe(0));
});

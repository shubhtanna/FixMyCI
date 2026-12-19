import { useStore } from "../../test-support/suite";
import { addLine, createOrder } from "./order";

useStore(103);

describe("adding the same SKU twice", () => {
  const l = { sku: "ORG-0001", quantity: 3, unitPriceCents: 100 };
  it("merges into one line", () =>
    expect(addLine(addLine(createOrder("c"), l), l).lines).toHaveLength(1));
  it("adds the quantities", () =>
    expect(addLine(addLine(createOrder("c"), l), l).lines[0]?.quantity).toBe(6));
  it("keeps other lines", () => {
    const o = addLine(addLine(createOrder("c"), l), { ...l, sku: "APL-0002" });
    expect(addLine(o, l).lines).toHaveLength(2);
  });
  it("enforces the line maximum after merging", () => {
    const big = { ...l, quantity: 60 };
    expect(() => addLine(addLine(createOrder("c"), big), big)).toThrow(/at most 99/);
  });
  it("keeps the first unit price", () => {
    const o = addLine(addLine(createOrder("c"), l), { ...l, unitPriceCents: 999 });
    expect(o.lines[0]?.unitPriceCents).toBe(100);
  });
});

import { useStore } from "../../test-support/suite";
import { pickProduct } from "../../test-support/seed";
import { addLine, createOrder, removeLine } from "./order";

const store = useStore(102);

describe("order lines", () => {
  const line = () => {
    const p = pickProduct(store(), "fruit");
    return { sku: p.sku, quantity: 2, unitPriceCents: p.priceCents };
  };
  it("adds a line", () => expect(addLine(createOrder("c"), line()).lines).toHaveLength(1));
  it("does not mutate the order", () => {
    const o = createOrder("c");
    addLine(o, line());
    expect(o.lines).toHaveLength(0);
  });
  it("removes a line", () => {
    const o = addLine(createOrder("c"), line());
    expect(removeLine(o, line().sku).lines).toHaveLength(0);
  });
  it("rejects a bad SKU", () =>
    expect(() => addLine(createOrder("c"), { ...line(), sku: "bad" })).toThrow());
  it("refuses to edit a placed order", () => {
    const o = { ...addLine(createOrder("c"), line()), status: "placed" as const };
    expect(() => addLine(o, line())).toThrow(/placed/);
  });
});

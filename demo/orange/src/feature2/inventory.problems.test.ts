import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { stockProblems } from "./inventory";

const store = useStore(214);

describe("stockProblems", () => {
  const cart = addItem(emptyCart(), { sku: "JUC-0001", quantity: 5, unitPriceCents: 1 });
  it("is empty when stock suffices", () =>
    expect(stockProblems(cart, new Map([["JUC-0001", 5]]))).toEqual([]));
  it("reports a shortage", () =>
    expect(stockProblems(cart, new Map([["JUC-0001", 2]]))).toEqual([
      { sku: "JUC-0001", wanted: 5, available: 2 },
    ]));
  it("treats unknown SKUs as zero stock", () =>
    expect(stockProblems(cart, new Map())[0]?.available).toBe(0));
  it("is empty for an empty cart", () => expect(stockProblems(emptyCart(), new Map())).toEqual([]));
  it("checks seeded stock", () => {
    const stock = new Map(store().products.map((p) => [p.sku, p.stock]));
    const p = store().products.find((x) => x.stock > 0 && x.stock < 99);
    if (!p) throw new Error("seed has no suitable product");
    const c = addItem(emptyCart(), { sku: p.sku, quantity: p.stock + 1, unitPriceCents: 1 });
    expect(stockProblems(c, stock)).toHaveLength(1);
  });
});

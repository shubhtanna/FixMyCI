import { useStore } from "../../test-support/suite";
import { addLine, createOrder, itemCount, lineTotal, subtotal } from "./order";

const store = useStore(104);

describe("order totals", () => {
  it("multiplies a line", () =>
    expect(lineTotal({ sku: "ORG-0001", quantity: 3, unitPriceCents: 250 })).toBe(750));
  it("an empty order totals zero", () => expect(subtotal(createOrder("c"))).toBe(0));
  it("sums lines", () => {
    let o = addLine(createOrder("c"), { sku: "ORG-0001", quantity: 2, unitPriceCents: 100 });
    o = addLine(o, { sku: "APL-0002", quantity: 1, unitPriceCents: 50 });
    expect(subtotal(o)).toBe(250);
  });
  it("counts items", () => {
    const o = addLine(createOrder("c"), { sku: "ORG-0001", quantity: 4, unitPriceCents: 1 });
    expect(itemCount(o)).toBe(4);
  });
  it("totals a large seeded order", () => {
    let o = createOrder("c");
    const products = store().products.slice(0, 40);
    for (const p of products)
      o = addLine(o, { sku: p.sku, quantity: 1, unitPriceCents: p.priceCents });
    expect(subtotal(o)).toBe(products.reduce((s, p) => s + p.priceCents, 0));
  });
});

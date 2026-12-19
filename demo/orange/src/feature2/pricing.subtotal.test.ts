import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { cartSubtotal, itemTotal } from "./pricing";

const store = useStore(208);

describe("cart subtotal", () => {
  it("multiplies an item", () =>
    expect(itemTotal({ sku: "JUC-0001", quantity: 3, unitPriceCents: 199 })).toBe(597));
  it("is zero when empty", () => expect(cartSubtotal(emptyCart())).toBe(0));
  it("sums items", () => {
    const c = addItem(addItem(emptyCart(), { sku: "JUC-0001", quantity: 2, unitPriceCents: 100 }), {
      sku: "SNK-0001",
      quantity: 1,
      unitPriceCents: 50,
    });
    expect(cartSubtotal(c)).toBe(250);
  });
  it("sums seeded products", () => {
    const ps = store().products.slice(0, 20);
    let c = emptyCart();
    for (const p of ps) c = addItem(c, { sku: p.sku, quantity: 1, unitPriceCents: p.priceCents });
    expect(cartSubtotal(c)).toBe(ps.reduce((s, p) => s + p.priceCents, 0));
  });
  it("tracks quantity changes", () =>
    expect(
      cartSubtotal(addItem(emptyCart(), { sku: "JUC-0001", quantity: 7, unitPriceCents: 10 })),
    ).toBe(70));
});

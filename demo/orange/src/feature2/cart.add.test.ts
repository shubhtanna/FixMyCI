import { pickProduct } from "../../test-support/seed";
import { useStore } from "../../test-support/suite";
import { addItem, cartQuantity, emptyCart } from "./cart";

const store = useStore(201);

describe("addItem", () => {
  const item = () => {
    const p = pickProduct(store(), "juice");
    return { sku: p.sku, quantity: 1, unitPriceCents: p.priceCents };
  };
  it("adds to an empty cart", () => expect(addItem(emptyCart(), item()).items).toHaveLength(1));
  it("counts quantity", () =>
    expect(cartQuantity(addItem(emptyCart(), { ...item(), quantity: 4 }))).toBe(4));
  it("does not mutate the cart", () => {
    const c = emptyCart();
    addItem(c, item());
    expect(c.items).toHaveLength(0);
  });
  it("keeps the owner", () => expect(addItem(emptyCart("cus_1"), item()).ownerId).toBe("cus_1"));
  it("adds different products as separate lines", () => {
    const a = pickProduct(store(), "fruit");
    const c = addItem(addItem(emptyCart(), item()), {
      sku: a.sku,
      quantity: 1,
      unitPriceCents: a.priceCents,
    });
    expect(c.items).toHaveLength(2);
  });
});

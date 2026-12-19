import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { maxCartItems } from "./limits";

useStore(207);

// Reads CART_MAX_ITEMS from the real environment, so CI and local runs agree only if it matches.
describe("cart limit from the environment", () => {
  it("matches CART_MAX_ITEMS or the default", () => {
    const raw = process.env.CART_MAX_ITEMS;
    const expected = raw && Number.parseInt(raw, 10) > 0 ? Number.parseInt(raw, 10) : 50;
    expect(maxCartItems()).toBe(expected);
  });
  it("lets a cart reach the limit", () => {
    const limit = Math.min(maxCartItems(), 99);
    expect(
      addItem(emptyCart(), { sku: "JUC-0001", quantity: limit, unitPriceCents: 1 }).items,
    ).toHaveLength(1);
  });
  it("is positive", () => expect(maxCartItems()).toBeGreaterThan(0));
  it("is an integer", () => expect(Number.isInteger(maxCartItems())).toBe(true));
  it("is stable between calls", () => expect(maxCartItems()).toBe(maxCartItems()));
});

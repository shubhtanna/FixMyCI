import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";

useStore(202);

const i = { sku: "JUC-0100", quantity: 2, unitPriceCents: 300 };

describe("adding the same SKU", () => {
  it("merges lines", () => expect(addItem(addItem(emptyCart(), i), i).items).toHaveLength(1));
  it("sums quantity", () => expect(addItem(addItem(emptyCart(), i), i).items[0]?.quantity).toBe(4));
  it("keeps the first price", () =>
    expect(
      addItem(addItem(emptyCart(), i), { ...i, unitPriceCents: 1 }).items[0]?.unitPriceCents,
    ).toBe(300));
  it("merges up to the cart limit", () => {
    const half = { ...i, quantity: 25 };
    expect(addItem(addItem(emptyCart(), half), half).items[0]?.quantity).toBe(50);
  });
  it("rejects a line over 99 after merging", () => {
    // Raise the cart limit so the per-line maximum is the rule that trips.
    const saved = process.env.CART_MAX_ITEMS;
    process.env.CART_MAX_ITEMS = "500";
    try {
      const c = { ...emptyCart(), items: [{ ...i, quantity: 95 }] };
      expect(() => addItem(c, { ...i, quantity: 5 })).toThrow(/at most 99/);
    } finally {
      if (saved === undefined) delete process.env.CART_MAX_ITEMS;
      else process.env.CART_MAX_ITEMS = saved;
    }
  });
});

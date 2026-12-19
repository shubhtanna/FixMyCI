import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { maxCartItems } from "./limits";

useStore(206);

describe("default cart limit", () => {
  const saved = process.env.CART_MAX_ITEMS;
  beforeEach(() => {
    delete process.env.CART_MAX_ITEMS;
  });
  afterAll(() => {
    if (saved !== undefined) process.env.CART_MAX_ITEMS = saved;
  });
  it("is 50", () => expect(maxCartItems()).toBe(50));
  it("allows 50 items", () =>
    expect(
      addItem(emptyCart(), { sku: "JUC-0001", quantity: 50, unitPriceCents: 1 }).items,
    ).toHaveLength(1));
  it("refuses 51 items", () => {
    const c = addItem(emptyCart(), { sku: "JUC-0001", quantity: 50, unitPriceCents: 1 });
    expect(() => addItem(c, { sku: "JUC-0002", quantity: 1, unitPriceCents: 1 })).toThrow(
      /limited to 50/,
    );
  });
  it("falls back on garbage", () => {
    process.env.CART_MAX_ITEMS = "lots";
    expect(maxCartItems()).toBe(50);
  });
  it("falls back on zero", () => {
    process.env.CART_MAX_ITEMS = "0";
    expect(maxCartItems()).toBe(50);
  });
});

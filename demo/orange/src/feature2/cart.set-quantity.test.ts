import { useStore } from "../../test-support/suite";
import { addItem, emptyCart, setQuantity } from "./cart";

useStore(203);

const cart = addItem(emptyCart(), { sku: "JUC-0100", quantity: 2, unitPriceCents: 300 });

describe("setQuantity", () => {
  it("changes the quantity", () =>
    expect(setQuantity(cart, "JUC-0100", 5).items[0]?.quantity).toBe(5));
  it("zero removes the line", () => expect(setQuantity(cart, "JUC-0100", 0).items).toHaveLength(0));
  it("rejects negative quantities", () =>
    expect(() => setQuantity(cart, "JUC-0100", -1)).toThrow());
  it("rejects unknown SKUs", () =>
    expect(() => setQuantity(cart, "XYZ-0001", 1)).toThrow(/not in the cart/));
  it("rejects more than 99", () =>
    expect(() => setQuantity(cart, "JUC-0100", 100)).toThrow(/at most 99/));
});

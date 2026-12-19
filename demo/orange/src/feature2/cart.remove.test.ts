import { useStore } from "../../test-support/suite";
import { addItem, emptyCart, removeItem } from "./cart";

useStore(204);

const cart = addItem(addItem(emptyCart(), { sku: "JUC-0100", quantity: 1, unitPriceCents: 1 }), {
  sku: "SNK-0200",
  quantity: 1,
  unitPriceCents: 1,
});

describe("removeItem", () => {
  it("removes one line", () => expect(removeItem(cart, "JUC-0100").items).toHaveLength(1));
  it("keeps the other line", () =>
    expect(removeItem(cart, "JUC-0100").items[0]?.sku).toBe("SNK-0200"));
  it("ignores unknown SKUs", () => expect(removeItem(cart, "ZZZ-0001").items).toHaveLength(2));
  it("can empty the cart", () =>
    expect(removeItem(removeItem(cart, "JUC-0100"), "SNK-0200").items).toEqual([]));
  it("does not mutate", () => {
    removeItem(cart, "JUC-0100");
    expect(cart.items).toHaveLength(2);
  });
});

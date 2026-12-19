import { useStore } from "../../test-support/suite";
import { emptyCart } from "./cart";
import { moveToCart } from "./wishlist";

useStore(219);

const list = { ownerId: "cus_1", skus: ["JUC-0001", "SNK-0002"] };

describe("moveToCart", () => {
  it("removes from the wishlist", () =>
    expect(moveToCart(list, emptyCart(), "JUC-0001", 100)[0].skus).toEqual(["SNK-0002"]));
  it("adds one to the cart", () =>
    expect(moveToCart(list, emptyCart(), "JUC-0001", 100)[1].items[0]?.quantity).toBe(1));
  it("uses the given price", () =>
    expect(moveToCart(list, emptyCart(), "JUC-0001", 250)[1].items[0]?.unitPriceCents).toBe(250));
  it("refuses SKUs not on the list", () =>
    expect(() => moveToCart(list, emptyCart(), "XYZ-0001", 1)).toThrow(/not on the wishlist/));
  it("merges with an item already in the cart", () => {
    const [, once] = moveToCart(list, emptyCart(), "JUC-0001", 100);
    expect(moveToCart(list, once, "JUC-0001", 100)[1].items[0]?.quantity).toBe(2);
  });
});

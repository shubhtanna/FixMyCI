import { useStore } from "../../test-support/suite";
import { emptyCart } from "./cart";
import { mergeCarts } from "./merge";

useStore(217);

describe("coupons when merging", () => {
  it("keeps the saved coupon", () =>
    expect(
      mergeCarts({ ...emptyCart("c"), couponCode: "A" }, { ...emptyCart(), couponCode: "B" })
        .couponCode,
    ).toBe("A"));
  it("takes the guest coupon if the saved cart has none", () =>
    expect(mergeCarts(emptyCart("c"), { ...emptyCart(), couponCode: "B" }).couponCode).toBe("B"));
  it("has none if neither does", () =>
    expect(mergeCarts(emptyCart("c"), emptyCart()).couponCode).toBeNull());
  it("does not change the guest cart", () => {
    const guest = { ...emptyCart(), couponCode: "B" };
    mergeCarts(emptyCart("c"), guest);
    expect(guest.couponCode).toBe("B");
  });
  it("does not change the saved cart", () => {
    const saved = emptyCart("c");
    mergeCarts(saved, { ...emptyCart(), couponCode: "B" });
    expect(saved.couponCode).toBeNull();
  });
});

import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { applyCoupon, couponDiscount } from "./coupons";

useStore(213);

const coupon = {
  code: "orange10",
  percent: 10,
  minSubtotalCents: 2000,
  expiresAt: "2030-01-01T00:00:00Z",
};
const now = new Date("2026-06-01T00:00:00Z");
const cart = addItem(emptyCart(), { sku: "JUC-0001", quantity: 1, unitPriceCents: 5000 });

describe("couponDiscount", () => {
  it("is zero without a coupon", () => expect(couponDiscount(cart, [coupon])).toBe(0));
  it("takes the coupon percent", () =>
    expect(couponDiscount(applyCoupon(cart, coupon, now), [coupon])).toBe(500));
  it("is zero for an unknown code", () =>
    expect(couponDiscount({ ...cart, couponCode: "NOPE" }, [coupon])).toBe(0));
  it("matches codes case-insensitively", () =>
    expect(couponDiscount({ ...cart, couponCode: "ORANGE10" }, [coupon])).toBe(500));
  it("follows the subtotal", () => {
    const bigger = addItem(applyCoupon(cart, coupon, now), {
      sku: "JUC-0002",
      quantity: 1,
      unitPriceCents: 5000,
    });
    expect(couponDiscount(bigger, [coupon])).toBe(1000);
  });
});

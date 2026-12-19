import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { applyCoupon } from "./coupons";

useStore(211);

const coupon = {
  code: "orange10",
  percent: 10,
  minSubtotalCents: 2000,
  expiresAt: "2030-01-01T00:00:00Z",
};
const now = new Date("2026-06-01T00:00:00Z");
const cart = addItem(emptyCart(), { sku: "JUC-0001", quantity: 1, unitPriceCents: 5000 });

describe("applyCoupon", () => {
  it("stores the code in upper case", () =>
    expect(applyCoupon(cart, coupon, now).couponCode).toBe("ORANGE10"));
  it("needs a minimum subtotal", () =>
    expect(() => applyCoupon(emptyCart(), coupon, now)).toThrow(/bigger cart/));
  it("rejects a blank code", () =>
    expect(() => applyCoupon(cart, { ...coupon, code: " " }, now)).toThrow(/coupon/));
  it("does not mutate", () => {
    applyCoupon(cart, coupon, now);
    expect(cart.couponCode).toBeNull();
  });
  it("replaces an earlier coupon", () =>
    expect(
      applyCoupon(applyCoupon(cart, coupon, now), { ...coupon, code: "x2" }, now).couponCode,
    ).toBe("X2"));
});

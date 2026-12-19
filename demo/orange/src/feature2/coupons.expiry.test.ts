import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { applyCoupon } from "./coupons";

useStore(212);

const coupon = {
  code: "orange10",
  percent: 10,
  minSubtotalCents: 2000,
  expiresAt: "2030-01-01T00:00:00Z",
};
const now = new Date("2026-06-01T00:00:00Z");
const cart = addItem(emptyCart(), { sku: "JUC-0001", quantity: 1, unitPriceCents: 5000 });

describe("coupon expiry", () => {
  it("works before expiry", () =>
    expect(applyCoupon(cart, coupon, now).couponCode).toBe("ORANGE10"));
  it("fails after expiry", () =>
    expect(() => applyCoupon(cart, coupon, new Date("2031-01-01"))).toThrow(/expired/));
  it("fails exactly at expiry", () =>
    expect(() => applyCoupon(cart, coupon, new Date(coupon.expiresAt))).toThrow(/expired/));
  it("works a second before expiry", () =>
    expect(
      applyCoupon(cart, coupon, new Date(Date.parse(coupon.expiresAt) - 1000)).couponCode,
    ).toBe("ORANGE10"));
  it("names the coupon", () =>
    expect(() => applyCoupon(cart, coupon, new Date("2031-01-01"))).toThrow(/ORANGE10/));
});

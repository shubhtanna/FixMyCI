import { percentOf } from "../shared/money";
import { requireNonEmpty } from "../shared/validate";
import type { Cart } from "./cart";
import { cartSubtotal } from "./pricing";

export interface Coupon {
  code: string;
  percent: number;
  minSubtotalCents: number;
  expiresAt: string;
}

export function applyCoupon(cart: Cart, coupon: Coupon, now: Date): Cart {
  const code = requireNonEmpty("coupon", coupon.code).toUpperCase();
  if (new Date(coupon.expiresAt) <= now) throw new Error(`coupon ${code} has expired`);
  if (cartSubtotal(cart) < coupon.minSubtotalCents) {
    throw new Error(`coupon ${code} needs a bigger cart`);
  }
  return { ...cart, couponCode: code };
}

export function couponDiscount(cart: Cart, coupons: Coupon[]): number {
  if (cart.couponCode === null) return 0;
  const coupon = coupons.find((c) => c.code.toUpperCase() === cart.couponCode);
  return coupon ? percentOf(cartSubtotal(cart), coupon.percent) : 0;
}

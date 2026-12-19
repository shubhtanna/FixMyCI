import { addItem, type Cart } from "./cart";

/** When a guest signs in, their guest cart is folded into the saved cart. */
export function mergeCarts(saved: Cart, guest: Cart): Cart {
  let merged: Cart = { ...saved, couponCode: saved.couponCode ?? guest.couponCode };
  for (const item of guest.items) merged = addItem(merged, item);
  return merged;
}

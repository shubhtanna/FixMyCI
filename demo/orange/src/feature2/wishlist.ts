import { validateSku } from "../shared/validate";
import { addItem, type Cart } from "./cart";

export interface Wishlist {
  ownerId: string;
  skus: string[];
}

export function toggleWish(list: Wishlist, sku: string): Wishlist {
  validateSku(sku);
  const skus = list.skus.includes(sku) ? list.skus.filter((s) => s !== sku) : [...list.skus, sku];
  return { ...list, skus };
}

export function moveToCart(
  list: Wishlist,
  cart: Cart,
  sku: string,
  priceCents: number,
): [Wishlist, Cart] {
  if (!list.skus.includes(sku)) throw new Error(`${sku} is not on the wishlist`);
  return [
    { ...list, skus: list.skus.filter((s) => s !== sku) },
    addItem(cart, { sku, quantity: 1, unitPriceCents: priceCents }),
  ];
}

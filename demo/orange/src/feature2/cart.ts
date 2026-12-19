import { validateQuantity, validateSku } from "../shared/validate";
import { maxCartItems } from "./limits";

export interface CartItem {
  sku: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Cart {
  ownerId: string | null;
  items: CartItem[];
  couponCode: string | null;
}

export function emptyCart(ownerId: string | null = null): Cart {
  return { ownerId, items: [], couponCode: null };
}

export function cartQuantity(cart: Cart): number {
  return cart.items.reduce((n, i) => n + i.quantity, 0);
}

export function addItem(cart: Cart, item: CartItem): Cart {
  validateSku(item.sku);
  validateQuantity(item.quantity);
  if (cartQuantity(cart) + item.quantity > maxCartItems()) {
    throw new Error(`cart is limited to ${maxCartItems()} items`);
  }
  const existing = cart.items.find((i) => i.sku === item.sku);
  const items = existing
    ? cart.items.map((i) =>
        i.sku === item.sku ? { ...i, quantity: validateQuantity(i.quantity + item.quantity) } : i,
      )
    : [...cart.items, { ...item }];
  return { ...cart, items };
}

export function setQuantity(cart: Cart, sku: string, quantity: number): Cart {
  if (quantity === 0) return removeItem(cart, sku);
  validateQuantity(quantity);
  if (!cart.items.some((i) => i.sku === sku)) throw new Error(`${sku} is not in the cart`);
  return { ...cart, items: cart.items.map((i) => (i.sku === sku ? { ...i, quantity } : i)) };
}

export function removeItem(cart: Cart, sku: string): Cart {
  return { ...cart, items: cart.items.filter((i) => i.sku !== sku) };
}

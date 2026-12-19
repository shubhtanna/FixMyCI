import { addMoney, type Currency, formatMoney, multiplyMoney } from "../shared/money";
import type { Cart, CartItem } from "./cart";

export function itemTotal(item: CartItem): number {
  return multiplyMoney(item.unitPriceCents, item.quantity);
}

export function cartSubtotal(cart: Cart): number {
  return addMoney(...cart.items.map(itemTotal));
}

export function priceSummary(cart: Cart, currency: Currency = "USD"): string {
  const count = cart.items.reduce((n, i) => n + i.quantity, 0);
  return `${count} item${count === 1 ? "" : "s"}, ${formatMoney(cartSubtotal(cart), currency)}`;
}

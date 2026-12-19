const DEFAULT_MAX_CART_ITEMS = 50;

/** Ops can raise or lower the cart limit per deployment with CART_MAX_ITEMS. */
export function maxCartItems(): number {
  const raw = process.env.CART_MAX_ITEMS;
  if (raw === undefined || raw === "") return DEFAULT_MAX_CART_ITEMS;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_CART_ITEMS;
}

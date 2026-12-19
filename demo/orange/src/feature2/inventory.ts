import type { Cart } from "./cart";

export type StockLevels = Map<string, number>;

export interface StockProblem {
  sku: string;
  wanted: number;
  available: number;
}

export function stockProblems(cart: Cart, stock: StockLevels): StockProblem[] {
  return cart.items
    .map((i) => ({ sku: i.sku, wanted: i.quantity, available: stock.get(i.sku) ?? 0 }))
    .filter((p) => p.wanted > p.available);
}

/** Reserves stock for every item, or nothing at all if any item is short. */
export function reserve(cart: Cart, stock: StockLevels): StockLevels {
  const problems = stockProblems(cart, stock);
  if (problems.length > 0) throw new Error(`short on ${problems.map((p) => p.sku).join(", ")}`);
  const next = new Map(stock);
  for (const i of cart.items) next.set(i.sku, (next.get(i.sku) ?? 0) - i.quantity);
  return next;
}

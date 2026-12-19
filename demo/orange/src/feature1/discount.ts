import { percentOf } from "../shared/money";
import { itemCount, type Order, subtotal } from "./order";

export type Discount =
  | { kind: "percent"; percent: number }
  | { kind: "fixed"; cents: number }
  | { kind: "bulk"; minItems: number; percent: number };

export function discountAmount(order: Order, discount: Discount): number {
  const base = subtotal(order);
  switch (discount.kind) {
    case "percent":
      return Math.min(base, percentOf(base, discount.percent));
    case "fixed":
      return Math.min(base, discount.cents);
    case "bulk":
      return itemCount(order) >= discount.minItems ? percentOf(base, discount.percent) : 0;
  }
}

/** Applies the single best discount; discounts never stack. */
export function bestDiscount(order: Order, discounts: Discount[]): number {
  return discounts.reduce((best, d) => Math.max(best, discountAmount(order, d)), 0);
}

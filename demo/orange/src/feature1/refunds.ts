import { allocate } from "../shared/money";
import { requirePositiveInt } from "../shared/validate";
import { type Order, lineTotal } from "./order";

export function refundable(order: Order): boolean {
  return order.status === "paid" || order.status === "delivered";
}

/** Splits a partial refund across lines in proportion to what each line cost. */
export function splitRefund(order: Order, cents: number): Record<string, number> {
  if (!refundable(order)) throw new Error(`cannot refund a ${order.status} order`);
  requirePositiveInt("refund", cents);
  const parts = allocate(cents, order.lines.map(lineTotal));
  return Object.fromEntries(order.lines.map((l, i) => [l.sku, parts[i] ?? 0]));
}

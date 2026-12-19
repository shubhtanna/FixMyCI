import { formatMoney } from "../shared/money";
import { lineTotal, type Order, subtotal } from "./order";

export function renderInvoice(
  order: Order,
  extras: { taxCents: number; shippingCents: number },
): string {
  const rows = order.lines.map(
    (l) => `${l.sku}  x${l.quantity}  ${formatMoney(lineTotal(l), order.currency)}`,
  );
  const total = subtotal(order) + extras.taxCents + extras.shippingCents;
  return [
    `INVOICE ${order.id}`,
    `Customer: ${order.customerId}`,
    ...rows,
    `Subtotal: ${formatMoney(subtotal(order), order.currency)}`,
    `Tax: ${formatMoney(extras.taxCents, order.currency)}`,
    `Shipping: ${formatMoney(extras.shippingCents, order.currency)}`,
    `Total: ${formatMoney(total, order.currency)}`,
  ].join("\n");
}

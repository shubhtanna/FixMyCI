import { type Order, itemCount, subtotal } from "./order";

export const FREE_SHIPPING_THRESHOLD_CENTS = 5000;

export function shippingCost(order: Order, express = false): number {
  if (order.lines.length === 0) return 0;
  if (!express && subtotal(order) >= FREE_SHIPPING_THRESHOLD_CENTS) return 0;
  const base = express ? 1500 : 500;
  const perItem = express ? 200 : 100;
  return base + perItem * Math.max(0, itemCount(order) - 1);
}

export function deliveryDays(country: string, express = false): number {
  const domestic = country === "US";
  if (express) return domestic ? 1 : 3;
  return domestic ? 3 : 7;
}

import { type Order, type OrderStatus, subtotal } from "./order";

export interface OrderQuery {
  status?: OrderStatus;
  customerId?: string;
  minTotalCents?: number;
}

export function searchOrders(orders: Order[], query: OrderQuery): Order[] {
  return orders.filter(
    (o) =>
      (query.status === undefined || o.status === query.status) &&
      (query.customerId === undefined || o.customerId === query.customerId) &&
      (query.minTotalCents === undefined || subtotal(o) >= query.minTotalCents),
  );
}

export function sortByTotal(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => subtotal(b) - subtotal(a));
}

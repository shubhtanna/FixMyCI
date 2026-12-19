import { addMoney, type Currency, multiplyMoney } from "../shared/money";
import { requireNonEmpty, validateQuantity, validateSku } from "../shared/validate";

export interface OrderLine {
  sku: string;
  quantity: number;
  unitPriceCents: number;
}

export type OrderStatus = "draft" | "placed" | "paid" | "shipped" | "delivered" | "cancelled";

export interface Order {
  id: string;
  customerId: string;
  currency: Currency;
  lines: OrderLine[];
  status: OrderStatus;
}

let nextId = 1;

export function createOrder(customerId: string, currency: Currency = "USD"): Order {
  return {
    id: `ord_${nextId++}`,
    customerId: requireNonEmpty("customerId", customerId),
    currency,
    lines: [],
    status: "draft",
  };
}

export function addLine(order: Order, line: OrderLine): Order {
  if (order.status !== "draft") throw new Error(`cannot edit a ${order.status} order`);
  validateSku(line.sku);
  validateQuantity(line.quantity);
  const existing = order.lines.find((l) => l.sku === line.sku);
  const lines = existing
    ? order.lines.map((l) =>
        l.sku === line.sku ? { ...l, quantity: validateQuantity(l.quantity + line.quantity) } : l,
      )
    : [...order.lines, { ...line }];
  return { ...order, lines };
}

export function removeLine(order: Order, sku: string): Order {
  if (order.status !== "draft") throw new Error(`cannot edit a ${order.status} order`);
  return { ...order, lines: order.lines.filter((l) => l.sku !== sku) };
}

export function lineTotal(line: OrderLine): number {
  return multiplyMoney(line.unitPriceCents, line.quantity);
}

export function subtotal(order: Order): number {
  return addMoney(...order.lines.map(lineTotal));
}

export function itemCount(order: Order): number {
  return order.lines.reduce((n, l) => n + l.quantity, 0);
}

import { useStore } from "../../test-support/suite";
import { addLine, createOrder, type Order } from "./order";
import { searchOrders } from "./search";

const store = useStore(121);

function orders(): Order[] {
  return store()
    .customers.slice(0, 30)
    .map((c, i) => ({
      ...addLine(createOrder(c.id), {
        sku: "ORG-0001",
        quantity: 1 + (i % 5),
        unitPriceCents: 1000,
      }),
      status: i % 3 === 0 ? "paid" : "draft",
    }));
}

describe("searchOrders", () => {
  it("returns everything for an empty query", () =>
    expect(searchOrders(orders(), {})).toHaveLength(30));
  it("filters by status", () =>
    expect(searchOrders(orders(), { status: "paid" })).toHaveLength(10));
  it("filters by customer", () =>
    expect(searchOrders(orders(), { customerId: "cus_3" })).toHaveLength(1));
  it("filters by minimum total", () =>
    expect(searchOrders(orders(), { minTotalCents: 5000 })).toHaveLength(6));
  it("combines filters", () =>
    expect(searchOrders(orders(), { status: "paid", minTotalCents: 4000 })).toHaveLength(4));
});

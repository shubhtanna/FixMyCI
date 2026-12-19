import { useStore } from "../../test-support/suite";
import { addLine, createOrder } from "./order";
import { sortByTotal } from "./search";
import { subtotal } from "./order";

useStore(122);

const mk = (price: number) =>
  addLine(createOrder("c"), { sku: "ORG-0001", quantity: 1, unitPriceCents: price });

describe("sortByTotal", () => {
  it("puts the biggest first", () =>
    expect(sortByTotal([mk(1), mk(3), mk(2)]).map(subtotal)).toEqual([3, 2, 1]));
  it("does not mutate its input", () => {
    const input = [mk(1), mk(2)];
    sortByTotal(input);
    expect(input.map(subtotal)).toEqual([1, 2]);
  });
  it("handles an empty list", () => expect(sortByTotal([])).toEqual([]));
  it("handles one order", () => expect(sortByTotal([mk(5)])).toHaveLength(1));
  it("keeps equal totals", () => expect(sortByTotal([mk(2), mk(2)]).map(subtotal)).toEqual([2, 2]));
});

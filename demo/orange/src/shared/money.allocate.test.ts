import { useStore } from "../../test-support/suite";
import { allocate } from "./money";

const store = useStore(13);

describe("allocate", () => {
  it("splits evenly when it can", () => expect(allocate(900, [1, 1, 1])).toEqual([300, 300, 300]));
  it("gives the remainder to the first parts", () =>
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]));
  it("respects ratios", () => expect(allocate(1000, [3, 1])).toEqual([750, 250]));
  it("rejects zero ratios", () => expect(() => allocate(100, [0, 0])).toThrow(RangeError));
  it("always sums back to the total", () => {
    const prices = store()
      .products.slice(0, 50)
      .map((p) => p.priceCents);
    const parts = allocate(99_999, prices);
    expect(parts.reduce((s, p) => s + p, 0)).toBe(99_999);
  });
});

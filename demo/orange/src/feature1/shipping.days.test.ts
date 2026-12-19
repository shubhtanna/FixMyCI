import { useStore } from "../../test-support/suite";
import { deliveryDays } from "./shipping";

const store = useStore(116);

describe("deliveryDays", () => {
  it("is 3 days domestic", () => expect(deliveryDays("US")).toBe(3));
  it("is 7 days abroad", () => expect(deliveryDays("DE")).toBe(7));
  it("is 1 day domestic express", () => expect(deliveryDays("US", true)).toBe(1));
  it("is 3 days abroad express", () => expect(deliveryDays("IN", true)).toBe(3));
  it("is defined for every seeded customer", () => {
    for (const c of store().customers.slice(0, 200))
      expect(deliveryDays(c.country)).toBeGreaterThan(0);
  });
});

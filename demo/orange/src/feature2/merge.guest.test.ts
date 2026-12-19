import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { mergeCarts } from "./merge";

useStore(216);

const item = (sku: string, quantity = 1) => ({ sku, quantity, unitPriceCents: 100 });

describe("mergeCarts", () => {
  it("keeps the saved owner", () =>
    expect(mergeCarts(emptyCart("cus_1"), emptyCart()).ownerId).toBe("cus_1"));
  it("adds guest items", () =>
    expect(
      mergeCarts(emptyCart("cus_1"), addItem(emptyCart(), item("JUC-0001"))).items,
    ).toHaveLength(1));
  it("sums shared SKUs", () => {
    const saved = addItem(emptyCart("cus_1"), item("JUC-0001", 2));
    const guest = addItem(emptyCart(), item("JUC-0001", 3));
    expect(mergeCarts(saved, guest).items[0]?.quantity).toBe(5);
  });
  it("keeps saved items", () => {
    const saved = addItem(emptyCart("cus_1"), item("SNK-0001"));
    expect(mergeCarts(saved, addItem(emptyCart(), item("JUC-0001"))).items).toHaveLength(2);
  });
  it("respects the cart limit", () => {
    const saved = addItem(emptyCart("cus_1"), item("SNK-0001", 45));
    expect(() => mergeCarts(saved, addItem(emptyCart(), item("JUC-0001", 10)))).toThrow(/limited/);
  });
});

import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { priceSummary } from "./pricing";

useStore(209);

describe("priceSummary", () => {
  it("describes an empty cart", () => expect(priceSummary(emptyCart())).toBe("0 items, $0.00"));
  it("uses the singular for one item", () =>
    expect(
      priceSummary(addItem(emptyCart(), { sku: "JUC-0001", quantity: 1, unitPriceCents: 250 })),
    ).toBe("1 item, $2.50"));
  it("uses the plural", () =>
    expect(
      priceSummary(addItem(emptyCart(), { sku: "JUC-0001", quantity: 3, unitPriceCents: 100 })),
    ).toBe("3 items, $3.00"));
  it("formats euros", () =>
    expect(
      priceSummary(
        addItem(emptyCart(), { sku: "JUC-0001", quantity: 1, unitPriceCents: 100 }),
        "EUR",
      ),
    ).toBe("1 item, €1.00"));
  it("formats thousands", () =>
    expect(
      priceSummary(addItem(emptyCart(), { sku: "JUC-0001", quantity: 1, unitPriceCents: 123456 })),
    ).toBe("1 item, $1,234.56"));
});

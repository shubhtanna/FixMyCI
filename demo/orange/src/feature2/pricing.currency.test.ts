import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { priceSummary } from "./pricing";

useStore(210);

const cart = addItem(emptyCart(), { sku: "JUC-0001", quantity: 2, unitPriceCents: 50_000 });

describe("cart currencies", () => {
  it("defaults to dollars", () => expect(priceSummary(cart)).toContain("$1,000.00"));
  it("rupees", () => expect(priceSummary(cart, "INR")).toContain("₹1,000.00"));
  it("euros", () => expect(priceSummary(cart, "EUR")).toContain("€1,000.00"));
  it("the count does not depend on currency", () =>
    expect(priceSummary(cart, "INR").startsWith("2 items")).toBe(true));
  it("negative never appears", () => expect(priceSummary(cart)).not.toContain("-"));
});

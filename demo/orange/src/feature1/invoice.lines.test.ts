import { useStore } from "../../test-support/suite";
import { renderInvoice } from "./invoice";
import { addLine, type Order } from "./order";

useStore(118);

const base: Order = {
  id: "ord_1",
  customerId: "cus_1",
  currency: "EUR",
  lines: [],
  status: "draft",
};
const one = addLine(base, { sku: "ORG-0001", quantity: 3, unitPriceCents: 100 });

describe("invoice contents", () => {
  it("starts with the order id", () =>
    expect(renderInvoice(one, { taxCents: 0, shippingCents: 0 }).split("\n")[0]).toBe(
      "INVOICE ord_1",
    ));
  it("uses the order currency", () =>
    expect(renderInvoice(one, { taxCents: 0, shippingCents: 0 })).toContain("€3.00"));
  it("includes tax and shipping in the total", () =>
    expect(renderInvoice(one, { taxCents: 57, shippingCents: 500 })).toContain("Total: €8.57"));
  it("lists every line", () => {
    const two = addLine(one, { sku: "APL-0002", quantity: 1, unitPriceCents: 5 });
    expect(renderInvoice(two, { taxCents: 0, shippingCents: 0 })).toContain("APL-0002  x1  €0.05");
  });
  it("handles an empty order", () =>
    expect(renderInvoice(base, { taxCents: 0, shippingCents: 0 })).toContain("Total: €0.00"));
});

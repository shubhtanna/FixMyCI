import { useStore } from "../../test-support/suite";
import { renderInvoice } from "./invoice";
import { addLine, type Order } from "./order";

useStore(117);

const base: Order = {
  id: "ord_42",
  customerId: "cus_7",
  currency: "USD",
  lines: [],
  status: "draft",
};

describe("renderInvoice", () => {
  it("matches the stored invoice", () => {
    let o = addLine(base, { sku: "ORG-0001", quantity: 2, unitPriceCents: 1250 });
    o = addLine(o, { sku: "APL-0420", quantity: 1, unitPriceCents: 399 });
    expect(renderInvoice(o, { taxCents: 201, shippingCents: 500 })).toMatchSnapshot();
  });
});

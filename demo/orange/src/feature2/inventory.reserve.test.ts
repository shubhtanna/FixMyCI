import { useStore } from "../../test-support/suite";
import { addItem, emptyCart } from "./cart";
import { reserve } from "./inventory";

useStore(215);

const cart = addItem(addItem(emptyCart(), { sku: "JUC-0001", quantity: 2, unitPriceCents: 1 }), {
  sku: "SNK-0001",
  quantity: 1,
  unitPriceCents: 1,
});

describe("reserve", () => {
  const stock = () =>
    new Map([
      ["JUC-0001", 5],
      ["SNK-0001", 1],
    ]);
  it("takes stock", () => expect(reserve(cart, stock()).get("JUC-0001")).toBe(3));
  it("can take the last unit", () => expect(reserve(cart, stock()).get("SNK-0001")).toBe(0));
  it("does not change the input", () => {
    const s = stock();
    reserve(cart, s);
    expect(s.get("JUC-0001")).toBe(5);
  });
  it("is all or nothing", () =>
    expect(() =>
      reserve(
        cart,
        new Map([
          ["JUC-0001", 5],
          ["SNK-0001", 0],
        ]),
      ),
    ).toThrow(/short on SNK-0001/));
  it("leaves other SKUs alone", () => {
    const s = stock().set("OTH-0001", 9);
    expect(reserve(cart, s).get("OTH-0001")).toBe(9);
  });
});

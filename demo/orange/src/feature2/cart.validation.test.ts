import { useStore } from "../../test-support/suite";
import { ValidationError } from "../shared/validate";
import { addItem, emptyCart } from "./cart";

useStore(205);

describe("cart validation", () => {
  it("rejects a malformed SKU", () =>
    expect(() => addItem(emptyCart(), { sku: "juice", quantity: 1, unitPriceCents: 1 })).toThrow(
      ValidationError,
    ));
  it("rejects zero quantity", () =>
    expect(() => addItem(emptyCart(), { sku: "JUC-0001", quantity: 0, unitPriceCents: 1 })).toThrow(
      /quantity/,
    ));
  it("rejects fractional quantity", () =>
    expect(() =>
      addItem(emptyCart(), { sku: "JUC-0001", quantity: 0.5, unitPriceCents: 1 }),
    ).toThrow());
  it("accepts a valid item", () =>
    expect(
      addItem(emptyCart(), { sku: "JUC-0001", quantity: 1, unitPriceCents: 1 }).items,
    ).toHaveLength(1));
  it("reports the sku field", () => {
    try {
      addItem(emptyCart(), { sku: "nope", quantity: 1, unitPriceCents: 1 });
    } catch (e) {
      expect((e as ValidationError).field).toBe("sku");
    }
  });
});

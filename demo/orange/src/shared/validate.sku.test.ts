import { useStore } from "../../test-support/suite";
import { ValidationError, validateSku } from "./validate";

const store = useStore(14);

describe("validateSku", () => {
  it("accepts three letters, a dash and four digits", () =>
    expect(validateSku("ORG-0001")).toBe("ORG-0001"));
  it("rejects lowercase", () => expect(() => validateSku("org-0001")).toThrow(ValidationError));
  it("rejects missing digits", () => expect(() => validateSku("ORG-01")).toThrow(/invalid SKU/));
  it("names the field", () => {
    try {
      validateSku("x");
      throw new Error("expected a throw");
    } catch (e) {
      expect((e as ValidationError).field).toBe("sku");
    }
  });
  it("accepts every seeded SKU", () => {
    for (const p of store().products.slice(0, 1000)) expect(validateSku(p.sku)).toBe(p.sku);
  });
});

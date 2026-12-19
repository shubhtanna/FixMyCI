import { useStore } from "../../test-support/suite";
import { maskEmail } from "./privacy";

const store = useStore(308);

describe("maskEmail", () => {
  it("keeps the first letter and the domain", () =>
    expect(maskEmail("ada@example.com")).toBe("a**@example.com"));
  it("masks one-letter users", () => expect(maskEmail("a@b.co")).toBe("a*@b.co"));
  it("never shows the full user", () => expect(maskEmail("orange@x.io")).not.toContain("orange"));
  it("keeps the domain", () =>
    expect(maskEmail("x@orange.test").endsWith("@orange.test")).toBe(true));
  it("masks every seeded email", () => {
    for (const c of store().customers.slice(0, 300)) expect(maskEmail(c.email)).not.toBe(c.email);
  });
});

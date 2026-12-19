import { useStore } from "../../test-support/suite";
import { requireNonEmpty, requireNonNegativeInt, requirePositiveInt } from "./validate";

const store = useStore(16);

describe("field validators", () => {
  it("requirePositiveInt accepts positives", () => expect(requirePositiveInt("n", 3)).toBe(3));
  it("requirePositiveInt rejects zero", () =>
    expect(() => requirePositiveInt("n", 0)).toThrow("n: must be"));
  it("requireNonNegativeInt accepts zero", () => expect(requireNonNegativeInt("n", 0)).toBe(0));
  it("requireNonEmpty trims", () => expect(requireNonEmpty("name", "  Ada ")).toBe("Ada"));
  it("requireNonEmpty rejects blanks", () => {
    expect(store().customers.every((c) => requireNonEmpty("name", c.name) === c.name)).toBe(true);
    expect(() => requireNonEmpty("name", "   ")).toThrow(/must not be empty/);
  });
});

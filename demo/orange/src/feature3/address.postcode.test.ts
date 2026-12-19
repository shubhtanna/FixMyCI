import { useStore } from "../../test-support/suite";
import { validatePostcode } from "./address";

useStore(306);

describe("validatePostcode", () => {
  it("accepts US ZIP and ZIP+4", () => {
    expect(validatePostcode("US", "94107")).toBe(true);
    expect(validatePostcode("US", "94107-1234")).toBe(true);
  });
  it("accepts a German postcode", () => expect(validatePostcode("DE", "10115")).toBe(true));
  it("accepts an Indian PIN", () => expect(validatePostcode("IN", "560001")).toBe(true));
  it("accepts a UK postcode", () => expect(validatePostcode("GB", "SW1A 1AA")).toBe(true));
  it("rejects the wrong shape", () => {
    expect(validatePostcode("DE", "1011")).toBe(false);
    expect(validatePostcode("FR", " ")).toBe(false);
  });
});

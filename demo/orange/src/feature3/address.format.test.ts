import { useStore } from "../../test-support/suite";
import { type Address, formatAddress, sameAddress } from "./address";

useStore(307);

const a: Address = { line1: " 1 Orange St ", city: "Berlin", postcode: "10115", country: "DE" };

describe("formatAddress", () => {
  it("formats three lines", () => expect(formatAddress(a)).toBe("1 Orange St\n10115 Berlin\nDE"));
  it("uppercases postcodes", () =>
    expect(formatAddress({ ...a, postcode: "sw1a 1aa", country: "GB" }).split("\n")[1]).toBe(
      "SW1A 1AA Berlin",
    ));
  it("compares case-insensitively", () =>
    expect(sameAddress(a, { ...a, city: "BERLIN" })).toBe(true));
  it("ignores surrounding spaces", () =>
    expect(sameAddress(a, { ...a, line1: "1 Orange St" })).toBe(true));
  it("tells different addresses apart", () =>
    expect(sameAddress(a, { ...a, postcode: "10117" })).toBe(false));
});

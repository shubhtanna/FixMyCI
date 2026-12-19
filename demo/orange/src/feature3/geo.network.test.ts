import { useStore } from "../../test-support/suite";
import { lookupPostcode } from "./geo";

useStore(312);

// This suite calls a real geocoding service. It only runs when ORANGE_NETWORK_TESTS=1, so
// normal runs stay offline and deterministic.
const live = process.env.ORANGE_NETWORK_TESTS === "1" ? describe : describe.skip;

live("lookupPostcode (live network)", () => {
  it("finds a US ZIP", async () =>
    expect((await lookupPostcode("US", "90210")).country).toBe("US"));
  it("finds a German postcode", async () =>
    expect((await lookupPostcode("DE", "10115")).country).toBe("DE"));
  it("rejects a nonsense postcode", async () =>
    expect(lookupPostcode("US", "00000")).rejects.toThrow(/lookup failed/));
  it("encodes spaces", async () => expect((await lookupPostcode("GB", "SW1A")).country).toBe("GB"));
  it("is case-insensitive on country", async () =>
    expect((await lookupPostcode("us", "10001")).country).toBe("US"));
});

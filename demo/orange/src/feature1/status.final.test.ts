import { useStore } from "../../test-support/suite";
import { isFinal } from "./status";

useStore(106);

describe("final statuses", () => {
  it("delivered is final", () => expect(isFinal("delivered")).toBe(true));
  it("cancelled is final", () => expect(isFinal("cancelled")).toBe(true));
  it("draft is not final", () => expect(isFinal("draft")).toBe(false));
  it("paid is not final", () => expect(isFinal("paid")).toBe(false));
  it("shipped is not final", () => expect(isFinal("shipped")).toBe(false));
});

import { useStore } from "../../test-support/suite";
import { canTransition } from "./status";

useStore(105);

describe("status transitions", () => {
  it("draft can be placed", () => expect(canTransition("draft", "placed")).toBe(true));
  it("placed can be paid", () => expect(canTransition("placed", "paid")).toBe(true));
  it("paid can ship", () => expect(canTransition("paid", "shipped")).toBe(true));
  it("shipped cannot be cancelled", () =>
    expect(canTransition("shipped", "cancelled")).toBe(false));
  it("draft cannot skip to shipped", () => expect(canTransition("draft", "shipped")).toBe(false));
});

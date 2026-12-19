import { useStore } from "../../test-support/suite";
import { quietHours } from "./notifications";

useStore(311);

describe("quietHours", () => {
  it("is quiet at 23:00", () => expect(quietHours(23)).toBe(true));
  it("is quiet at 03:00", () => expect(quietHours(3)).toBe(true));
  it("starts at 22:00", () => expect(quietHours(22)).toBe(true));
  it("ends at 07:00", () => expect(quietHours(7)).toBe(false));
  it("is not quiet at noon", () => expect(quietHours(12)).toBe(false));
});

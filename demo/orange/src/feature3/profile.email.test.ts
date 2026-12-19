import { useStore } from "../../test-support/suite";
import { changeEmail, createProfile } from "./profile";

useStore(303);
const now = new Date("2026-01-02T03:04:05Z");

const p = createProfile("u", "a@b.co", "Ada", now);

describe("changeEmail", () => {
  it("changes the email", () => expect(changeEmail(p, "new@b.co").email).toBe("new@b.co"));
  it("lowercases it", () => expect(changeEmail(p, "NEW@B.CO").email).toBe("new@b.co"));
  it("rejects a bad email", () => expect(() => changeEmail(p, "a b@c.d")).toThrow());
  it("keeps the rest", () => expect(changeEmail(p, "x@y.zz").displayName).toBe("Ada"));
  it("does not mutate", () => {
    changeEmail(p, "x@y.zz");
    expect(p.email).toBe("a@b.co");
  });
});

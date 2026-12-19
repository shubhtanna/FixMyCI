import { useStore } from "../../test-support/suite";
import { createProfile, initials } from "./profile";

useStore(302);
const now = new Date("2026-01-02T03:04:05Z");

describe("display names and initials", () => {
  it("rejects one-letter names", () =>
    expect(() => createProfile("u", "a@b.co", "A", now)).toThrow(/2–40/));
  it("rejects very long names", () =>
    expect(() => createProfile("u", "a@b.co", "x".repeat(41), now)).toThrow(/2–40/));
  it("takes two initials", () =>
    expect(initials(createProfile("u", "a@b.co", "ada lovelace", now))).toBe("AL"));
  it("takes one initial for one word", () =>
    expect(initials(createProfile("u", "a@b.co", "Ada", now))).toBe("A"));
  it("ignores extra words", () =>
    expect(initials(createProfile("u", "a@b.co", "Ada King Lovelace", now))).toBe("AK"));
});

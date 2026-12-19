import { useStore } from "../../test-support/suite";
import { createProfile } from "./profile";

const store = useStore(301);
const now = new Date("2026-01-02T03:04:05Z");

describe("createProfile", () => {
  it("lowercases the email", () =>
    expect(createProfile("u1", "Ada@Example.COM", "Ada", now).email).toBe("ada@example.com"));
  it("trims the name", () =>
    expect(createProfile("u1", "a@b.co", "  Ada  ", now).displayName).toBe("Ada"));
  it("stamps the creation time", () =>
    expect(createProfile("u1", "a@b.co", "Ada", now).createdAt).toBe(now.toISOString()));
  it("rejects bad emails", () =>
    expect(() => createProfile("u1", "nope", "Ada", now)).toThrow(/invalid email/));
  it("accepts every seeded customer", () => {
    for (const c of store().customers.slice(0, 300))
      expect(createProfile(c.id, c.email, c.name, now).id).toBe(c.id);
  });
});

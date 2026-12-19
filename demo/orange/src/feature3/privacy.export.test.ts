import { useStore } from "../../test-support/suite";
import { anonymize, exportData } from "./privacy";
import { createProfile } from "./profile";

useStore(309);
const now = new Date("2026-01-02T03:04:05Z");

const p = createProfile("u9", "ada@example.com", "Ada Lovelace", now);

describe("data export and deletion", () => {
  it("exports every field", () =>
    expect(Object.keys(exportData(p)).sort()).toEqual(["createdAt", "displayName", "email", "id"]));
  it("exports the values", () => expect(exportData(p).email).toBe("ada@example.com"));
  it("anonymizes the email", () => expect(anonymize(p).email).toBe("deleted+u9@orange.invalid"));
  it("anonymizes the name", () => expect(anonymize(p).displayName).toBe("Deleted user"));
  it("keeps the id", () => expect(anonymize(p).id).toBe("u9"));
});

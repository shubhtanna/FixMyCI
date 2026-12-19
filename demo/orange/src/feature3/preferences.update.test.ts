import { useStore } from "../../test-support/suite";
import { DEFAULT_PREFERENCES, type Preferences, updatePreferences } from "./preferences";

useStore(304);

describe("updatePreferences", () => {
  it("changes the language", () =>
    expect(updatePreferences(DEFAULT_PREFERENCES, { language: "hi" }).language).toBe("hi"));
  it("changes the theme", () =>
    expect(updatePreferences(DEFAULT_PREFERENCES, { theme: "dark" }).theme).toBe("dark"));
  it("keeps unspecified fields", () =>
    expect(updatePreferences(DEFAULT_PREFERENCES, { newsletter: true }).language).toBe("en"));
  it("rejects unknown languages", () =>
    expect(() =>
      updatePreferences(DEFAULT_PREFERENCES, { language: "xx" } as unknown as Partial<Preferences>),
    ).toThrow(/language/));
  it("rejects unknown themes", () =>
    expect(() =>
      updatePreferences(DEFAULT_PREFERENCES, { theme: "neon" } as unknown as Partial<Preferences>),
    ).toThrow(/theme/));
});

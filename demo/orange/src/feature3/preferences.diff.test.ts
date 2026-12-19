import { useStore } from "../../test-support/suite";
import { DEFAULT_PREFERENCES, diffPreferences } from "./preferences";

useStore(305);

describe("diffPreferences", () => {
  it("is empty for equal preferences", () =>
    expect(diffPreferences(DEFAULT_PREFERENCES, { ...DEFAULT_PREFERENCES })).toEqual([]));
  it("finds one change", () =>
    expect(diffPreferences(DEFAULT_PREFERENCES, { ...DEFAULT_PREFERENCES, theme: "dark" })).toEqual(
      ["theme"],
    ));
  it("finds every change", () =>
    expect(
      diffPreferences(DEFAULT_PREFERENCES, { language: "de", theme: "light", newsletter: true }),
    ).toHaveLength(3));
  it("is symmetric", () => {
    const b = { ...DEFAULT_PREFERENCES, newsletter: true };
    expect(diffPreferences(DEFAULT_PREFERENCES, b)).toEqual(
      diffPreferences(b, DEFAULT_PREFERENCES),
    );
  });
  it("the defaults are stable", () =>
    expect(DEFAULT_PREFERENCES).toEqual({ language: "en", theme: "system", newsletter: false }));
});

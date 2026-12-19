import { useStore } from "../../test-support/suite";
import { channelsFor } from "./notifications";
import { DEFAULT_PREFERENCES } from "./preferences";

useStore(310);

describe("channelsFor", () => {
  it("sends security mail by email", () =>
    expect(channelsFor("security", DEFAULT_PREFERENCES, false)).toEqual(["email"]));
  it("adds SMS for security when there is a phone", () =>
    expect(channelsFor("security", DEFAULT_PREFERENCES, true)).toEqual(["email", "sms"]));
  it("skips marketing without consent", () =>
    expect(channelsFor("marketing", DEFAULT_PREFERENCES, true)).toEqual([]));
  it("sends marketing with consent", () =>
    expect(channelsFor("marketing", { ...DEFAULT_PREFERENCES, newsletter: true }, true)).toEqual([
      "email",
    ]));
  it("sends order updates by email and push", () =>
    expect(channelsFor("orders", DEFAULT_PREFERENCES, false)).toEqual(["email", "push"]));
});

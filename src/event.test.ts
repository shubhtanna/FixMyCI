import { describe, expect, it } from "vitest";
import { parseMode, readEvent, sampleRateFor } from "./event.js";

const repo = { repository: { default_branch: "main" } };

describe("readEvent", () => {
  it("trusts only a push to the default branch", () => {
    expect(readEvent("push", "refs/heads/main", repo, "shadow").trusted).toBe(true);
    expect(readEvent("push", "refs/heads/feature", repo, "shadow").trusted).toBe(false);
    expect(
      readEvent(
        "pull_request",
        "refs/pull/1/merge",
        { ...repo, pull_request: { number: 1 } },
        "enforce",
      ).trusted,
    ).toBe(false);
    expect(
      readEvent("merge_group", "refs/heads/gh-readonly-queue/main/x", repo, "enforce").trusted,
    ).toBe(false);
    expect(readEvent("schedule", "refs/heads/main", repo, "audit").trusted).toBe(false);
    expect(readEvent("workflow_dispatch", "refs/heads/main", repo, "shadow").trusted).toBe(false);
    expect(readEvent("push", "refs/heads/main", {}, "shadow").trusted).toBe(false);
  });
  it("forces full on the label, the commit message and mode full", () => {
    const pr = { ...repo, pull_request: { number: 7, labels: [{ name: "ci-once:full" }] } };
    expect(readEvent("pull_request", "refs/pull/7/merge", pr, "enforce")).toMatchObject({
      forceFull: true,
      prNumber: 7,
    });
    expect(
      readEvent(
        "push",
        "refs/heads/x",
        { ...repo, head_commit: { message: "fix [ci full]" } },
        "enforce",
      ).forceFull,
    ).toBe(true);
    expect(readEvent("push", "refs/heads/x", repo, "full").forceFull).toBe(true);
    expect(readEvent("push", "refs/heads/x", repo, "enforce").forceFull).toBe(false);
  });
  it("refuses pull_request_target", () => {
    expect(readEvent("pull_request_target", "refs/heads/main", repo, "shadow").unsupported).toMatch(
      /not supported/,
    );
  });
});

describe("modes", () => {
  it("defaults to shadow and rejects unknown", () => {
    expect(parseMode("")).toBe("shadow");
    expect(parseMode("Enforce")).toBe("enforce");
    expect(() => parseMode("auto")).toThrow();
  });
  it("samples only in enforce", () => {
    expect(sampleRateFor("enforce")).toBe(0.05);
    expect(sampleRateFor("shadow")).toBe(0);
  });
});

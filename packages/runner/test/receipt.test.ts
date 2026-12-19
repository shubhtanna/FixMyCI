import { describe, expect, it } from "vitest";
import type { RunReport } from "../../core/src/contract.js";
import {
  billedMinutesSaved,
  formatDuration,
  renderReceipt,
  shouldSuggestEnforce,
} from "../src/receipt.js";

const base: RunReport = {
  mode: "enforce",
  fellBack: false,
  reason: "src/feature2/cart.ts changed (12 files)",
  testFiles: { total: 60, run: 12, reused: 48 },
  tests: { total: 300, run: 58, reused: 242 },
  wallMs: 62_000,
  fullRunEstimateMs: 190_000,
  billedMinutesSavedEstimate: 2,
  dollarsSavedEstimate: 0.012,
  escapes: 0,
  sampled: 3,
  selectionMs: 40,
  baseline: { commit: "a1b2c3d4e5", createdAt: "2026-12-19T08:00:00Z" },
  failedTests: 0,
  passed: true,
};

describe("billedMinutesSaved", () => {
  it("rounds each job up to a whole minute before subtracting", () => {
    expect(billedMinutesSaved(190_000, 62_000)).toBe(4 - 2);
    expect(billedMinutesSaved(61_000, 59_000)).toBe(1); // 2 billed minutes vs 1
    expect(billedMinutesSaved(50_000, 10_000)).toBe(0); // both round to 1 minute
    expect(billedMinutesSaved(120_000, 120_000)).toBe(0);
  });
  it("is never negative", () => {
    expect(billedMinutesSaved(10_000, 200_000)).toBe(0);
  });
});

describe("shouldSuggestEnforce", () => {
  const now = new Date("2026-12-30T00:00:00Z");
  it("needs 7 days and 20 runs with 0 escapes", () => {
    expect(
      shouldSuggestEnforce({ firstRunAt: "2026-12-20T00:00:00Z", runs: 20, escapes: 0 }, now, 0),
    ).toBe(true);
    expect(
      shouldSuggestEnforce({ firstRunAt: "2026-12-20T00:00:00Z", runs: 19, escapes: 0 }, now, 0),
    ).toBe(false);
    expect(
      shouldSuggestEnforce({ firstRunAt: "2026-12-25T00:00:00Z", runs: 40, escapes: 0 }, now, 0),
    ).toBe(false);
    expect(
      shouldSuggestEnforce({ firstRunAt: "2026-12-20T00:00:00Z", runs: 20, escapes: 1 }, now, 0),
    ).toBe(false);
    expect(
      shouldSuggestEnforce({ firstRunAt: "2026-12-20T00:00:00Z", runs: 20, escapes: 0 }, now, 1),
    ).toBe(false);
    expect(shouldSuggestEnforce(null, now, 0)).toBe(false);
  });
});

describe("renderReceipt", () => {
  const input = {
    wouldReuse: 0,
    baselineAge: "2 hours ago",
    ratePerMinute: 0.006,
    suggestEnforce: false,
    enforceEstimateMs: null,
    flakyFiles: [],
    warnings: [],
  };
  it("renders the enforce receipt", () => {
    const r = renderReceipt({ ...input, report: base });
    expect(r).toContain("12 of 60 test files run · 48 reused · 58 of 300 tests run");
    expect(r).toContain("Time: 1m 02s  (full run estimate: 3m 10s · about 2m 08s saved)");
    expect(r).toContain("about 2 min saved");
    expect(r).toContain("$0.012 at $0.006/min");
    expect(r).toContain("Baseline: a1b2c3d, recorded 2 hours ago");
    expect(r).toContain("ci-once-proof");
  });
  it("renders the shadow line and the enforce suggestion", () => {
    const report = {
      ...base,
      mode: "shadow" as const,
      testFiles: { total: 60, run: 60, reused: 0 },
      billedMinutesSavedEstimate: 0,
      sampled: 0,
    };
    const r = renderReceipt({
      ...input,
      report,
      wouldReuse: 48,
      suggestEnforce: true,
      enforceEstimateMs: 30_000,
    });
    expect(r).toContain("would reuse 48 of 60 test files, escapes 0");
    expect(r).toContain("(with enforce, estimate: 30s)");
    expect(r).toContain("`mode: enforce`");
    expect(r).not.toContain("Billed");
  });
  it("renders the fallback line", () => {
    const report = {
      ...base,
      fellBack: true,
      reason: "no baseline found for this OS and Node version (first run)",
    };
    expect(renderReceipt({ ...input, report }).split("\n")[0]).toBe(
      "CI ONCE ran the full suite: no baseline found for this OS and Node version (first run). ✅",
    );
  });
  it("labels an unknown rate", () => {
    expect(renderReceipt({ ...input, report: base, ratePerMinute: null })).toContain(
      "dollar rate unknown",
    );
  });
  it("formats durations", () => {
    expect(formatDuration(59_400)).toBe("59s");
    expect(formatDuration(190_000)).toBe("3m 10s");
  });
});

describe("parallelFactor", () => {
  it("scales reused durations by this run's wall-clock per summed duration, capped at 1", async () => {
    const { parallelFactor } = await import("../src/report.js");
    const r = (durationMs: number) => ({
      file: "x",
      status: "passed" as const,
      durationMs,
      tests: [],
      failureMessage: null,
    });
    expect(parallelFactor(10_000, [r(20_000), r(20_000)])).toBe(0.25);
    expect(parallelFactor(50_000, [r(20_000)])).toBe(1);
    expect(parallelFactor(3_000, [])).toBe(1);
  });
});

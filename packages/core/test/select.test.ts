import { describe, expect, it } from "vitest";
import { pickSample, select } from "../src/index.js";
import { base, DEFAULT_RECORDS, FILES, passed, rec, sel, T0 } from "./helpers.js";

const runOf = (s: ReturnType<typeof select>) =>
  Object.fromEntries(s.run.map((r) => [r.file, r.reason]));
const reused = (s: ReturnType<typeof select>) => s.reuse.map((r) => r.file).sort();
const HOUR = 3600_000;

describe("select: full-run rules", () => {
  it("null baseline => full run", () => {
    const s = select(sel(null, FILES));
    expect(s.fullRunReason).toBe("no baseline");
    expect(s.run).toHaveLength(3);
    expect(s.reuse).toHaveLength(0);
  });
  it("envKey mismatch => full run", () => {
    const { baseline } = base();
    expect(select(sel(baseline, FILES, { envKey: "f".repeat(64) })).fullRunReason).toMatch(
      /environment/,
    );
  });
  it("baseline older than 7 days => full run", () => {
    const { baseline } = base();
    const now = new Date(T0.getTime() + 7 * 24 * HOUR + 1);
    expect(select(sel(baseline, FILES, { now })).fullRunReason).toBe("baseline older than 7 days");
  });
  it("F9: changed global input => full run", () => {
    const { baseline } = base();
    const files = { ...FILES, "package.json": '{"name":"y"}' };
    expect(select(sel(baseline, files)).fullRunReason).toBe("global: package.json");
  });
  it("added global input => full run", () => {
    const { baseline } = base();
    expect(select(sel(baseline, { ...FILES, ".nvmrc": "22" })).fullRunReason).toBe(
      "global: .nvmrc",
    );
  });
  it("removed global input => full run", () => {
    const { baseline } = base();
    const files = { ...FILES };
    delete files["jest.config.cjs"];
    expect(select(sel(baseline, files)).fullRunReason).toBe("global: jest.config.cjs");
  });
  it("extra global pattern added => full run", () => {
    const { baseline } = base();
    const files = { ...FILES, "tools/gen.js": "x" };
    expect(select(sel(baseline, files, { extraGlobalPatterns: ["tools/**"] })).fullRunReason).toBe(
      "global: tools/gen.js",
    );
  });
  it("A1: module file added in a directory no test lists => full run", () => {
    const { baseline } = base();
    const files = { ...FILES, "lib/new.js": "x" };
    expect(select(sel(baseline, files)).fullRunReason).toBe(
      "new file with no known dependents: lib/new.js",
    );
  });
  it("A1: non-module file added in an unlisted directory does not force a full run", () => {
    const { baseline } = base();
    const s = select(sel(baseline, { ...FILES, "docs/readme.md": "x" }));
    expect(s.fullRunReason).toBeNull();
    expect(reused(s)).toHaveLength(3);
  });
  it("A1: new test file in a new directory is not a full run; helper beside it is", () => {
    const { baseline } = base();
    const s = select(sel(baseline, { ...FILES, "src/d/d.test.js": "test('d',()=>{})" }));
    expect(s.fullRunReason).toBeNull();
    expect(runOf(s)).toEqual({ "src/d/d.test.js": { kind: "new" } });
    const s2 = select(sel(baseline, { ...FILES, "src/d/d.test.js": "x", "src/d/h.js": "x" }));
    expect(s2.fullRunReason).toBe("new file with no known dependents: src/d/h.js");
  });
  it("baseline without a directory map => full run", () => {
    const { baseline } = base();
    delete baseline.repoDirs;
    expect(select(sel(baseline, FILES)).fullRunReason).toBe("baseline has no directory map");
  });
  it("repo view without scanDirs => full run", () => {
    const { baseline } = base();
    const args = sel(baseline, FILES);
    delete args.repo.scanDirs;
    expect(select(args).fullRunReason).toMatch(/cannot list/);
  });
});

describe("select: per-file rules", () => {
  it("unchanged tree => everything reused, with proof", () => {
    const { baseline } = base();
    const s = select(sel(baseline, FILES));
    expect(s.fullRunReason).toBeNull();
    expect(s.run).toEqual([]);
    expect(reused(s)).toEqual(["src/a/a.test.js", "src/b/b.test.js", "src/c/c.test.js"]);
    expect(s.reuse[0]?.baselineCommit).toBe("c1");
    expect(s.reuse[0]?.inputsCompared).toBeGreaterThan(0);
    expect(s.selectionMs).toBeGreaterThanOrEqual(0);
  });
  it("new test file => run (new); siblings' tests rerun conservatively (dir-changed)", () => {
    const { baseline } = base();
    const s = select(sel(baseline, { ...FILES, "src/a/a2.test.js": "test('x',()=>{})" }));
    expect(runOf(s)).toEqual({
      "src/a/a.test.js": { kind: "dir-changed", dirs: ["src/a"] },
      "src/a/a2.test.js": { kind: "new" },
    });
  });
  it("tainted => run", () => {
    const records = [
      ...DEFAULT_RECORDS.slice(0, 2),
      rec("src/c/c.test.js", ["src/c/c.test.js"], {
        taints: [{ kind: "network", detail: "fetch" }],
      }),
    ];
    const { baseline } = base(FILES, { records });
    expect(runOf(select(sel(baseline, FILES)))["src/c/c.test.js"]).toEqual({
      kind: "tainted",
      why: "network: fetch",
    });
  });
  it("flaky => run", () => {
    const { baseline } = base(FILES, { flakyFiles: ["src/c/c.test.js"] });
    expect(runOf(select(sel(baseline, FILES)))["src/c/c.test.js"]).toEqual({ kind: "flaky" });
  });
  it("not passed => run", () => {
    const { baseline } = base(FILES, {
      results: DEFAULT_RECORDS.map((r, i) =>
        passed(r.testPath.slice(5), i === 2 ? "failed" : "passed"),
      ),
    });
    expect(runOf(select(sel(baseline, FILES)))["src/c/c.test.js"]).toEqual({ kind: "not-passed" });
  });
  it("skipped => run (not-passed)", () => {
    const { baseline } = base(FILES, {
      results: DEFAULT_RECORDS.map((r, i) =>
        passed(r.testPath.slice(5), i === 2 ? "skipped" : "passed"),
      ),
    });
    expect(runOf(select(sel(baseline, FILES)))["src/c/c.test.js"]).toEqual({ kind: "not-passed" });
  });
  it("nondeterministic record expires after 24 h, not before", () => {
    const files = { ...FILES, "src/c/c.js": "module.exports = Math.random();" };
    const { baseline } = base(files);
    expect(baseline.testFiles["src/c/c.test.js"]?.nondeterministic).toBe(true);
    expect(baseline.testFiles["src/a/a.test.js"]?.nondeterministic).toBe(false);
    expect(
      reused(select(sel(baseline, files, { now: new Date(T0.getTime() + 23 * HOUR) }))),
    ).toContain("src/c/c.test.js");
    const s = select(sel(baseline, files, { now: new Date(T0.getTime() + 25 * HOUR) }));
    expect(runOf(s)["src/c/c.test.js"]).toMatchObject({ kind: "expired" });
    expect(reused(s)).toEqual(["src/a/a.test.js", "src/b/b.test.js"]);
  });
  it("reuseCount >= 20 => run (expired)", () => {
    const { baseline } = base();
    (baseline.testFiles["src/c/c.test.js"] as { reuseCount: number }).reuseCount = 20;
    expect(runOf(select(sel(baseline, FILES)))["src/c/c.test.js"]).toMatchObject({
      kind: "expired",
    });
    (baseline.testFiles["src/c/c.test.js"] as { reuseCount: number }).reuseCount = 19;
    expect(reused(select(sel(baseline, FILES)))).toContain("src/c/c.test.js");
  });
  it("record older than 7 days => run (expired)", () => {
    const { baseline } = base();
    (baseline.testFiles["src/c/c.test.js"] as { recordedAtTime: string }).recordedAtTime =
      "2026-11-20T00:00:00.000Z";
    expect(runOf(select(sel(baseline, FILES)))["src/c/c.test.js"]).toMatchObject({
      kind: "expired",
    });
  });
  it("F7: changed shared input => both dependents run, third reused", () => {
    const { baseline } = base();
    const s = select(
      sel(baseline, { ...FILES, "src/shared/money.js": "module.exports = (n) => n * 2;" }),
    );
    expect(runOf(s)).toEqual({
      "src/a/a.test.js": { kind: "changed", paths: ["src/shared/money.js"] },
      "src/b/b.test.js": { kind: "changed", paths: ["src/shared/money.js"] },
    });
    expect(reused(s)).toEqual(["src/c/c.test.js"]);
  });
  it("changed test file itself => run", () => {
    const { baseline } = base();
    const s = select(sel(baseline, { ...FILES, "src/c/c.test.js": "changed" }));
    expect(runOf(s)["src/c/c.test.js"]).toEqual({ kind: "changed", paths: ["src/c/c.test.js"] });
  });
  it("missing input => run (changed)", () => {
    const { baseline } = base();
    const files = { ...FILES };
    delete files["src/c/c.js"];
    expect(runOf(select(sel(baseline, files)))["src/c/c.test.js"]).toEqual({
      kind: "changed",
      paths: ["src/c/c.js"],
    });
  });
  it("A1: sibling added next to an input => dir-changed", () => {
    const { baseline } = base();
    const s = select(sel(baseline, { ...FILES, "src/c/c.json": "{}" }));
    expect(s.fullRunReason).toBeNull();
    expect(runOf(s)).toEqual({ "src/c/c.test.js": { kind: "dir-changed", dirs: ["src/c"] } });
  });
  it("listed directory changed => dir-changed", () => {
    const files = { ...FILES, "tpl/a.txt": "a" };
    const records = [
      ...DEFAULT_RECORDS.slice(0, 2),
      rec("src/c/c.test.js", ["src/c/c.test.js", "src/c/c.js"], { listedDirs: ["/mem/tpl"] }),
    ];
    const { baseline } = base(files, { records });
    const s = select(sel(baseline, { ...files, "tpl/b.txt": "b" }));
    expect(runOf(s)).toEqual({ "src/c/c.test.js": { kind: "dir-changed", dirs: ["tpl"] } });
  });
  it("env value changed => env-changed; unchanged => reuse", () => {
    const records = [
      ...DEFAULT_RECORDS.slice(0, 2),
      rec("src/c/c.test.js", ["src/c/c.test.js", "src/c/c.js"], {
        envKeys: ["FEATURE_FLAG", "TZ"],
      }),
    ];
    const { baseline } = base(FILES, { records, processEnv: { FEATURE_FLAG: "on", TZ: "UTC" } });
    expect(
      reused(select(sel(baseline, FILES, { processEnv: { FEATURE_FLAG: "on", TZ: "UTC" } }))),
    ).toContain("src/c/c.test.js");
    expect(
      runOf(select(sel(baseline, FILES, { processEnv: { FEATURE_FLAG: "off", TZ: "UTC" } })))[
        "src/c/c.test.js"
      ],
    ).toEqual({ kind: "env-changed", keys: ["FEATURE_FLAG"] });
    expect(
      runOf(select(sel(baseline, FILES, { processEnv: { TZ: "UTC" } })))["src/c/c.test.js"],
    ).toEqual({ kind: "env-changed", keys: ["FEATURE_FLAG"] });
    expect(
      runOf(select(sel(baseline, FILES, { processEnv: { FEATURE_FLAG: "on" } })))[
        "src/c/c.test.js"
      ],
    ).toEqual({ kind: "env-changed", keys: ["TZ"] });
  });
  it("tampered fingerprint => run", () => {
    const { baseline } = base();
    (baseline.testFiles["src/c/c.test.js"] as { fingerprint: string }).fingerprint = "0".repeat(64);
    expect(runOf(select(sel(baseline, FILES)))["src/c/c.test.js"]).toMatchObject({
      kind: "changed",
    });
  });
  it("deleted test file disappears", () => {
    const { baseline } = base();
    const files = { ...FILES };
    delete files["src/c/c.test.js"];
    const s = select(sel(baseline, files));
    expect(s.fullRunReason).toBeNull();
    expect(reused(s)).toEqual(["src/a/a.test.js", "src/b/b.test.js"]);
    expect(s.run).toEqual([]);
  });
});

describe("select: sampling (A4)", () => {
  it("samples at least one when rate > 0, deterministically", () => {
    const { baseline } = base();
    const a = select(sel(baseline, FILES, { sampleRate: 0.05, sampleSeed: "x" }));
    const b = select(sel(baseline, FILES, { sampleRate: 0.05, sampleSeed: "x" }));
    expect(a.run.filter((r) => r.reason.kind === "sampled")).toHaveLength(1);
    expect(a.run).toEqual(b.run);
    expect(a.reuse).toHaveLength(2);
  });
  it("rate 0 samples nothing; rounding", () => {
    expect(pickSample(["a", "b"], 0, "s").size).toBe(0);
    expect(
      pickSample(
        Array.from({ length: 100 }, (_, i) => `f${i}`),
        0.05,
        "s",
      ).size,
    ).toBe(5);
    expect(pickSample([], 0.5, "s").size).toBe(0);
  });
});

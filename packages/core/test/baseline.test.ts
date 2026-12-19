import { describe, expect, it } from "vitest";
import {
  buildBaseline,
  computeEnvKey,
  createMemoryRepoView,
  fingerprint,
  parseBaseline,
  recordEnvValue,
  UNSET,
} from "../src/index.js";
import { base, DEFAULT_RECORDS, ENV, ENV_KEY, FILES, passed, rec, sel, T0 } from "./helpers.js";

const SECRET = "hunter2-super-secret-value-9f8e7d";

describe("env hashing (A2)", () => {
  it("raw only for allowlisted keys; others salted hashes; unset hashed the same way", () => {
    expect(recordEnvValue("TZ", "UTC", "ab")).toBe("UTC");
    expect(recordEnvValue("NODE_ENV", undefined, "ab")).toBe(UNSET);
    const h = recordEnvValue("FEATURE_FLAG", "on", "ab");
    expect(h).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(recordEnvValue("FEATURE_FLAG", "on", "cd")).not.toBe(h);
    expect(recordEnvValue("FEATURE_FLAG", undefined, "ab")).toMatch(/^sha256:/);
    expect(recordEnvValue("API_TOKEN", "x", "ab")).toBeNull();
  });
  it("E: no raw secret or non-allowlisted value appears anywhere in the baseline", () => {
    const records = [
      rec("src/a/a.test.js", ["src/a/a.test.js", "src/a/a.js"], {
        envKeys: ["GITHUB_TOKEN", "DB_PASSWORD"],
      }),
      rec("src/b/b.test.js", ["src/b/b.test.js", "src/b/b.js"], { envKeys: ["FEATURE_FLAG"] }),
      rec("src/c/c.test.js", ["src/c/c.test.js", "src/c/c.js"], { envKeys: ["TZ"] }),
    ];
    const env = {
      GITHUB_TOKEN: SECRET,
      DB_PASSWORD: SECRET,
      FEATURE_FLAG: `${SECRET}-flag`,
      TZ: "UTC",
    };
    const { baseline } = base(FILES, { records, processEnv: env });
    const json = JSON.stringify(baseline);
    expect(json).not.toContain(SECRET);
    expect(json).not.toContain('GITHUB_TOKEN":'); // the key's value is not stored at all
    const a = baseline.testFiles["src/a/a.test.js"];
    expect(a?.tainted).toMatch(/secret-env/);
    expect(a?.envKeys).toEqual({});
    expect(baseline.testFiles["src/c/c.test.js"]?.envKeys).toEqual({ TZ: "UTC" });
  });
  it("enumerated process.env taints the file", () => {
    const records = [rec("src/c/c.test.js", ["src/c/c.test.js"], { envEnumerated: true })];
    const { baseline } = base(FILES, { records });
    expect(baseline.testFiles["src/c/c.test.js"]?.tainted).toBe("enumerated process.env");
  });
  it("envKey covers every env field and the schema major", () => {
    expect(computeEnvKey(ENV, 1)).toBe(computeEnvKey({ ...ENV, matrix: {} }, 1));
    expect(computeEnvKey(ENV, 2)).not.toBe(ENV_KEY);
    expect(computeEnvKey({ ...ENV, runnerImage: "ubuntu24/2026" }, 1)).not.toBe(ENV_KEY);
    expect(computeEnvKey({ ...ENV, matrix: { node: 20 } }, 1)).not.toBe(ENV_KEY);
  });
});

describe("fingerprint", () => {
  it("is stable under key order and changes with any part", () => {
    const p = {
      testFileHash: "t",
      inputs: { b: "2", a: "1" },
      listedDirs: { d: "x" },
      envKeys: { K: "v" },
      envKey: "e",
    };
    const q = { ...p, inputs: { a: "1", b: "2" } };
    expect(fingerprint(p)).toBe(fingerprint(q));
    expect(fingerprint({ ...p, envKey: "f" })).not.toBe(fingerprint(p));
    expect(fingerprint({ ...p, listedDirs: {} })).not.toBe(fingerprint(p));
    expect(fingerprint({ ...p, envKeys: { K: "w" } })).not.toBe(fingerprint(p));
  });
});

describe("buildBaseline", () => {
  it("widens with static imports, adds parent dirs, excludes globals, validates", () => {
    // The record misses src/a/a.js; static widening from the test file finds it.
    const records = [rec("src/a/a.test.js", ["src/a/a.test.js"])];
    const { baseline } = base(FILES, { records });
    const a = baseline.testFiles["src/a/a.test.js"];
    expect(Object.keys(a?.inputs ?? {}).sort()).toEqual([
      "src/a/a.js",
      "src/a/a.test.js",
      "src/shared/money.js",
    ]);
    expect(Object.keys(a?.listedDirs ?? {}).sort()).toEqual(["src/a", "src/shared"]);
    expect(Object.keys(baseline.globalInputs).sort()).toEqual(["jest.config.cjs", "package.json"]);
    expect(baseline.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(baseline.repoDirs).toBeDefined();
    expect(() => parseBaseline(JSON.parse(JSON.stringify(baseline)))).not.toThrow();
  });
  it("a result without a record is tainted", () => {
    const { baseline } = base(FILES, { records: [], results: [passed("src/c/c.test.js")] });
    expect(baseline.testFiles["src/c/c.test.js"]?.tainted).toMatch(/recorder-not-attached/);
  });
  it("uses a fresh salt per baseline", () => {
    expect(base().baseline.salt).not.toBe(base().baseline.salt);
  });
  it("carries reused records forward with reuseCount+1, re-salted, still reusable", () => {
    const records = [
      ...DEFAULT_RECORDS.slice(0, 2),
      rec("src/c/c.test.js", ["src/c/c.test.js", "src/c/c.js"], { envKeys: ["FLAG"] }),
    ];
    const env = { FLAG: "on" };
    const { baseline: b1, repo } = base(FILES, { records, processEnv: env });
    const b2 = buildBaseline({
      previous: b1,
      repo,
      repoName: "o/r",
      commit: "c2",
      env: ENV,
      envKey: ENV_KEY,
      records: [],
      results: [],
      flakyFiles: [],
      reused: ["src/c/c.test.js"],
      processEnv: env,
      now: new Date(T0.getTime() + 1000),
    });
    const c = b2.testFiles["src/c/c.test.js"];
    expect(c?.reuseCount).toBe(1);
    expect(c?.recordedAtCommit).toBe("c1");
    expect(c?.envKeys.FLAG).not.toBe(b1.testFiles["src/c/c.test.js"]?.envKeys.FLAG);
    expect(Object.keys(b2.testFiles)).toEqual(["src/c/c.test.js"]);
    expect(b2.shadow).toEqual(b1.shadow);
  });
  it("flaky: needs 3 clean passes on the same fingerprint", () => {
    const repo = createMemoryRepoView(FILES);
    const records = [rec("src/c/c.test.js", ["src/c/c.test.js", "src/c/c.js"])];
    const mk = (previous: ReturnType<typeof buildBaseline> | null, flakyFiles: string[]) =>
      buildBaseline({
        previous,
        repo,
        repoName: "o/r",
        commit: "c",
        env: ENV,
        envKey: ENV_KEY,
        records,
        results: [passed("src/c/c.test.js")],
        flakyFiles,
        reused: [],
        processEnv: {},
        now: T0,
      });
    let b = mk(null, ["src/c/c.test.js"]);
    expect(b.testFiles["src/c/c.test.js"]).toMatchObject({ flaky: true, cleanStreak: 0 });
    b = mk(b, []);
    expect(b.testFiles["src/c/c.test.js"]).toMatchObject({ flaky: true, cleanStreak: 1 });
    b = mk(b, []);
    expect(b.testFiles["src/c/c.test.js"]).toMatchObject({ flaky: true, cleanStreak: 2 });
    b = mk(b, []);
    expect(b.testFiles["src/c/c.test.js"]).toMatchObject({ flaky: false, cleanStreak: 3 });
  });
  it("flaky: a fingerprint change restarts the streak", () => {
    const records = [rec("src/c/c.test.js", ["src/c/c.test.js", "src/c/c.js"])];
    const args = (
      repo: ReturnType<typeof createMemoryRepoView>,
      previous: ReturnType<typeof buildBaseline> | null,
      flakyFiles: string[],
    ) => ({
      previous,
      repo,
      repoName: "o/r",
      commit: "c",
      env: ENV,
      envKey: ENV_KEY,
      records,
      results: [passed("src/c/c.test.js")],
      flakyFiles,
      reused: [],
      processEnv: {},
      now: T0,
    });
    const r1 = createMemoryRepoView(FILES);
    let b = buildBaseline(args(r1, null, ["src/c/c.test.js"]));
    b = buildBaseline(args(r1, b, []));
    b = buildBaseline(args(r1, b, []));
    const r2 = createMemoryRepoView({ ...FILES, "src/c/c.js": "module.exports = 4;" });
    b = buildBaseline(args(r2, b, []));
    expect(b.testFiles["src/c/c.test.js"]).toMatchObject({ flaky: true, cleanStreak: 1 });
  });
  it("sel helper sanity", () => expect(sel(null, FILES).testFiles).toHaveLength(3));
});

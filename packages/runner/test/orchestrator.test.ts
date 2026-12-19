import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import type {
  Baseline,
  CoreApi,
  JestFileResult,
  RepoView,
  Selection,
} from "../../core/src/contract.js";
import type { JestDriver } from "../src/driver.js";
import type { ExecFn } from "../src/exec.js";
import type { JestRunOutcome } from "../src/jest-run.js";
import { type RunOptions, runOnce } from "../src/orchestrator.js";
import { LocalFolderStore } from "../src/store.js";

const FILES = ["a.test.ts", "b.test.ts", "c.test.ts"];
const res = (file: string, status: "passed" | "failed" = "passed"): JestFileResult => ({
  file,
  status,
  durationMs: 30_000,
  tests: [{ name: "t", status, durationMs: 30_000 }],
  failureMessage: status === "failed" ? "x" : null,
});
const tfb = (status: "passed" | "failed" = "passed") => ({
  status,
  durationMs: 30_000,
  tests: [{ name: "t", status, durationMs: 30_000 }],
  inputs: {},
  listedDirs: {},
  envKeys: {},
  tainted: null,
  flaky: false,
  cleanStreak: 1,
  nondeterministic: false,
  fingerprint: "fp",
  recordedAtCommit: "base1",
  recordedAtTime: "2026-12-19T00:00:00Z",
  reuseCount: 0,
});
const baseline = (): Baseline => ({
  schemaVersion: 1,
  repo: "o/r",
  commit: "base1",
  createdAt: "2026-12-19T00:00:00Z",
  envKey: "env1",
  env: { os: "linux", arch: "x64", node: "22.1", jest: "30", runnerImage: null, matrix: {} },
  salt: "s",
  globalInputs: {},
  testFiles: Object.fromEntries(FILES.map((f) => [f, tfb()])),
  shadow: { firstRunAt: "2026-12-01T00:00:00Z", runs: 25, escapes: 0 },
});

function setup(
  sel: Selection,
  runs: ((files: string[] | null) => JestFileResult[])[] = [],
  exitCode = 0,
) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ci-once-orch-"));
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ scripts: { test: "jest" } }));
  const store = new LocalFolderStore(path.join(root, "store"));
  const jestCalls: { files: string[] | null; record: boolean; retry: boolean }[] = [];
  const execCalls: string[] = [];
  const saved: Baseline[] = [];
  const core: CoreApi = {
    computeEnvKey: () => "env1",
    parseBaseline: (j) => {
      if ((j as { schemaVersion?: number }).schemaVersion !== 1) throw new Error("bad schema");
      return j as Baseline;
    },
    select: () => sel,
    buildBaseline: (a) => {
      const b = { ...baseline(), commit: a.commit };
      saved.push(b);
      return b;
    },
  };
  const jest: JestDriver = {
    config: {},
    listTests: async () => FILES,
    run: async (files, o): Promise<JestRunOutcome> => {
      jestCalls.push({ files, ...o });
      const make = runs.shift() ?? ((f) => (f ?? FILES).map((x) => res(x)));
      return { results: make(files), exitCode, wallMs: 1, flakyFiles: [], records: [] };
    },
  };
  const exec: ExecFn = async (cmd) => {
    execCalls.push(cmd);
    return { exitCode: 0, stdout: "", stderr: "" };
  };
  let t = 0;
  const deps = {
    core,
    store,
    exec,
    jest,
    repo: {} as RepoView,
    env: baseline().env,
    processEnv: {},
    now: () => new Date("2026-12-19T12:00:00Z"),
    clock: () => (t += 20_000),
    log: () => {},
  };
  const opts: RunOptions = {
    root,
    mode: "enforce",
    testCommand: "npm test",
    jestBin: "npx jest",
    trusted: false,
    forceFull: false,
    extraGlobalPatterns: [],
    repoName: "o/r",
    commit: "head1",
    sampleRate: 0.05,
    outDir: path.join(root, ".ci-once"),
  };
  return { root, store, deps, opts, jestCalls, execCalls, saved };
}

const selection = (run: Selection["run"], reuse: string[]): Selection => ({
  fullRunReason: null,
  run,
  reuse: reuse.map((file) => ({
    file,
    fingerprint: "fp",
    baselineCommit: "base1",
    inputsCompared: 4,
  })),
  selectionMs: 3,
});

describe("runOnce", () => {
  it("enforce: runs only the selection and reuses the rest", async () => {
    const s = setup(
      selection(
        [{ file: "a.test.ts", reason: { kind: "changed", paths: ["src/a.ts"] } }],
        ["b.test.ts", "c.test.ts"],
      ),
    );
    await s.store.save("env1", baseline());
    const { report, receipt } = await runOnce(s.opts, s.deps);
    expect(s.jestCalls).toEqual([{ files: ["a.test.ts"], record: false, retry: false }]);
    expect(report).toMatchObject({
      passed: true,
      fellBack: false,
      testFiles: { total: 3, run: 1, reused: 2 },
      tests: { total: 3, run: 1, reused: 2 },
    });
    expect(report.reason).toBe("src/a.ts changed (1 file)");
    expect(receipt).toContain("1 of 3 test files run");
    const proof = JSON.parse(fs.readFileSync(path.join(s.opts.outDir, "proof.json"), "utf8"));
    expect(proof.reused).toHaveLength(2);
    expect(proof.run[0]).toEqual({ path: "a.test.ts", reason: "changed: src/a.ts" });
    expect(fs.existsSync(path.join(s.opts.outDir, "report.json"))).toBe(true);
  });

  it("enforce: a sampled mismatch invalidates the baseline and runs the full command", async () => {
    const s = setup(
      selection([{ file: "b.test.ts", reason: { kind: "sampled" } }], ["c.test.ts"]),
      [() => [res("b.test.ts", "failed")]],
    );
    await s.store.save("env1", baseline());
    const { report, receipt } = await runOnce(s.opts, s.deps);
    expect(await s.store.load("env1")).toBeNull();
    expect(s.execCalls).toEqual(["npm test"]);
    expect(report).toMatchObject({ fellBack: true, escapes: 1, passed: true });
    expect(receipt).toContain("sampled reuse mismatch in b.test.ts");
  });

  it("enforce: a failing fresh test fails the job", async () => {
    const s = setup(
      selection([{ file: "a.test.ts", reason: { kind: "new" } }], []),
      [() => [res("a.test.ts", "failed")]],
      1,
    );
    await s.store.save("env1", baseline());
    const { report } = await runOnce(s.opts, s.deps);
    expect(report.passed).toBe(false);
  });

  it("shadow (default): full run, counts escapes, never reuses", async () => {
    const s = setup(
      selection([], ["a.test.ts", "b.test.ts", "c.test.ts"]),
      [() => FILES.map((f) => res(f, f === "c.test.ts" ? "failed" : "passed"))],
      1,
    );
    await s.store.save("env1", baseline());
    const { report, receipt } = await runOnce({ ...s.opts, mode: "shadow" }, s.deps);
    expect(s.jestCalls).toEqual([{ files: null, record: false, retry: false }]);
    expect(report).toMatchObject({ escapes: 1, passed: false, testFiles: { run: 3, reused: 0 } });
    expect(receipt).toContain("would reuse 3 of 3 test files, escapes 1");
    expect(receipt).not.toContain("mode: enforce");
  });

  it("shadow: suggests enforce after enough clean history", async () => {
    const s = setup(selection([], ["a.test.ts"]));
    await s.store.save("env1", baseline());
    const { receipt } = await runOnce({ ...s.opts, mode: "shadow" }, s.deps);
    expect(receipt).toContain("would reuse 1 of 3 test files, escapes 0");
    expect(receipt).toContain("`mode: enforce`");
  });

  it("trusted push: always a full recorded run, saves baseline and bumps shadow runs", async () => {
    const s = setup(selection([], FILES));
    await s.store.save("env1", baseline());
    const { report } = await runOnce({ ...s.opts, mode: "shadow", trusted: true }, s.deps);
    expect(s.jestCalls).toEqual([{ files: null, record: true, retry: true }]);
    expect(report.passed).toBe(true);
    const stored = (await s.store.load("env1"))?.baseline as Baseline;
    expect(stored.commit).toBe("head1");
    expect(stored.shadow.runs).toBe(26);
  });

  it("trusted push with a failure saves nothing", async () => {
    const s = setup(
      selection([], []),
      [() => [res("a.test.ts", "failed"), res("b.test.ts"), res("c.test.ts")]],
      1,
    );
    const { report } = await runOnce({ ...s.opts, mode: "full", trusted: true }, s.deps);
    expect(report.passed).toBe(false);
    expect(s.saved).toHaveLength(0);
    expect(await s.store.load("env1")).toBeNull();
  });

  it("untrusted full mode never saves", async () => {
    const s = setup(selection([], []));
    await runOnce({ ...s.opts, mode: "full" }, s.deps);
    expect(s.jestCalls[0]).toEqual({ files: null, record: false, retry: false });
    expect(s.saved).toHaveLength(0);
  });

  it("audit: an escape invalidates the baseline", async () => {
    const s = setup(
      selection([], ["a.test.ts"]),
      [() => FILES.map((f) => res(f, f === "a.test.ts" ? "failed" : "passed"))],
      1,
    );
    await s.store.save("env1", baseline());
    const { report } = await runOnce({ ...s.opts, mode: "audit" }, s.deps);
    expect(report.escapes).toBe(1);
    expect(await s.store.load("env1")).toBeNull();
  });

  it("enforce without a baseline runs everything", async () => {
    const s = setup(selection([], FILES));
    const { report } = await runOnce(s.opts, s.deps);
    expect(s.jestCalls[0]?.files).toBeNull();
    expect(report.reason).toContain("first run");
    expect(report.fellBack).toBe(false);
  });

  it("an unreadable baseline is treated as none", async () => {
    const s = setup(selection([], FILES));
    await s.store.save("env1", { ...baseline(), schemaVersion: 99 } as unknown as Baseline);
    const { report } = await runOnce(s.opts, s.deps);
    expect(report.reason).toBe("baseline unreadable");
    expect(report.fellBack).toBe(true);
    expect(report.testFiles.reused).toBe(0);
    expect(s.jestCalls[0]?.files).toBeNull();
  });

  it("any internal error falls back to the full test command", async () => {
    const s = setup(selection([], []));
    s.deps.jest.listTests = async () => {
      throw new Error("listTests exploded");
    };
    const { report, receipt } = await runOnce(s.opts, s.deps);
    expect(s.execCalls).toEqual(["npm test"]);
    expect(report).toMatchObject({
      fellBack: true,
      passed: true,
      reason: "internal error: listTests exploded",
    });
    expect(receipt.split("\n")[0]).toContain(
      "CI ONCE ran the full suite: internal error: listTests exploded",
    );
  });

  it("fails safe when Jest skips a selected file", async () => {
    const s = setup(selection([{ file: "a.test.ts", reason: { kind: "new" } }], []), [() => []]);
    await s.store.save("env1", baseline());
    const { report } = await runOnce(s.opts, s.deps);
    expect(report.fellBack).toBe(true);
    expect(s.execCalls).toEqual(["npm test"]);
  });

  it("an unsupported setup falls back with a clear reason", async () => {
    const s = setup(selection([], []));
    fs.writeFileSync(
      path.join(s.root, "package.json"),
      JSON.stringify({ scripts: { test: "jest" }, workspaces: ["packages/*"] }),
    );
    const { report } = await runOnce(s.opts, s.deps);
    expect(report.fellBack).toBe(true);
    expect(report.reason).toMatch(/^unsupported setup: .*workspaces/);
  });

  it("a test command it cannot reproduce falls back with the fix in the reason", async () => {
    const s = setup(selection([], FILES));
    fs.writeFileSync(
      path.join(s.root, "package.json"),
      JSON.stringify({ scripts: { test: "eslint . && jest" } }),
    );
    const { report } = await runOnce(s.opts, s.deps);
    expect(report.fellBack).toBe(true);
    expect(report.reason).toMatch(/^unsupported setup: .*test-command/);
    expect(s.jestCalls).toEqual([]);
    expect(s.execCalls).toEqual(["npm test"]);
  });

  it("keys baselines by the command's flags and hands the parsed command to the driver", async () => {
    const s = setup(selection([], FILES));
    fs.writeFileSync(
      path.join(s.root, "package.json"),
      JSON.stringify({ scripts: { test: "TZ=UTC jest --coverage" } }),
    );
    const keyed: unknown[] = [];
    let given: unknown = null;
    const driver = s.deps.jest;
    const deps = {
      ...s.deps,
      core: {
        ...s.deps.core,
        computeEnvKey: (env: unknown) => {
          keyed.push(env);
          return "env1";
        },
      },
      jest: async (command: unknown) => {
        given = command;
        return driver;
      },
    };
    await s.store.save("env1", baseline());
    const { report, receipt } = await runOnce(s.opts, deps);
    expect(JSON.stringify(keyed[0])).toContain("--coverage");
    expect(given).toMatchObject({ args: ["--coverage"], env: { TZ: "UTC" }, coverage: true });
    expect(report.testFiles.reused).toBe(3);
    expect(receipt).toMatch(/Coverage covers only the test files that ran/);
  });
});

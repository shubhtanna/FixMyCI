import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import type { ExecFn } from "../src/exec.js";
import { parseJestJson, recorderEnv, runJest } from "../src/jest-run.js";

const root = "/repo";
const file = (
  name: string,
  status: "passed" | "failed",
  tests: [string, string][] = [["t", status]],
) => ({
  name: path.join(root, name),
  status,
  message: status === "failed" ? "boom" : "",
  perfStats: { runtime: 100 },
  assertionResults: tests.map(([title, s]) => ({
    ancestorTitles: ["suite"],
    title,
    status: s,
    duration: 5,
  })),
});

describe("parseJestJson", () => {
  it("maps files, names and statuses", () => {
    const r = parseJestJson(
      {
        testResults: [
          file("src/a.test.ts", "passed", [
            ["x", "passed"],
            ["y", "pending"],
          ]),
          file("src/b.test.ts", "failed"),
        ],
      },
      root,
    );
    expect(r[0]).toEqual({
      file: "src/a.test.ts",
      status: "passed",
      durationMs: 100,
      tests: [
        { name: "suite › x", status: "passed", durationMs: 5 },
        { name: "suite › y", status: "skipped", durationMs: 5 },
      ],
      failureMessage: null,
    });
    expect(r[1]?.status).toBe("failed");
    expect(r[1]?.failureMessage).toBe("boom");
  });
  it("treats a file with no tests or an exec error as failed", () => {
    const r = parseJestJson(
      {
        testResults: [
          { ...file("a.test.ts", "passed", []) },
          { ...file("b.test.ts", "passed"), testExecError: {} },
        ],
      },
      root,
    );
    expect(r.map((x) => x.status)).toEqual(["failed", "failed"]);
  });
  it("throws on malformed output", () => {
    expect(() => parseJestJson({}, root)).toThrow();
  });
});

describe("recorderEnv", () => {
  it("appends to an existing NODE_OPTIONS", () => {
    const env = recorderEnv({ NODE_OPTIONS: "--max-old-space-size=4096" }, root, {
      recordDir: "/r",
      preload: "/p.js",
      baseEnv: "/e.js",
    });
    expect(env.NODE_OPTIONS).toBe("--max-old-space-size=4096 --require /p.js");
    expect(env.CI_ONCE_RECORD_DIR).toBe("/r");
    expect(env.CI_ONCE_BASE_ENV).toBe("/e.js");
  });
});

/** A fake Jest: each call writes the next scripted results file. */
function fakeJest(
  work: string,
  scripts: { files: object[]; exit: number }[],
): { exec: ExecFn; calls: string[][] } {
  const calls: string[][] = [];
  const exec: ExecFn = async (_cmd, args) => {
    calls.push(args);
    const s = scripts.shift();
    if (!s) throw new Error("unexpected jest call");
    fs.writeFileSync(path.join(work, "results.json"), JSON.stringify({ testResults: s.files }));
    return { exitCode: s.exit, stdout: "", stderr: "" };
  };
  return { exec, calls };
}

describe("runJest retry", () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "ci-once-run-"));
  const inv = {
    root,
    workDir: work,
    jestBin: "npx jest",
    configPath: "/c.cjs",
    processEnv: {},
    recording: null,
    reporter: "/rec/reporter.js",
  };
  let t = 0;
  const clock = () => (t += 10);

  it("marks a file that fails then passes as flaky, and the job follows the retry", async () => {
    const { exec, calls } = fakeJest(work, [
      { files: [file("a.test.ts", "passed"), file("b.test.ts", "failed")], exit: 1 },
      { files: [file("b.test.ts", "passed")], exit: 0 },
    ]);
    const retried: string[][] = [];
    const out = await runJest(inv, exec, clock, {
      enabled: true,
      configFor: (f) => (retried.push(f), "/retry.cjs"),
    });
    expect(retried).toEqual([[path.join(root, "b.test.ts")]]);
    expect(calls[1]).toContain("/retry.cjs");
    expect(out.flakyFiles).toEqual(["b.test.ts"]);
    expect(out.exitCode).toBe(0);
    expect(out.results.every((r) => r.status === "passed")).toBe(true);
  });

  it("reads results through the reporter, never --json (it moves verbose console output to stderr)", async () => {
    const seen: { args: string[]; env?: Record<string, string | undefined> }[] = [];
    const exec: ExecFn = async (_cmd, args, opts) => {
      seen.push({ args, env: opts?.env });
      fs.writeFileSync(
        path.join(work, "results.json"),
        JSON.stringify({ testResults: [file("a.test.ts", "passed")] }),
      );
      return { exitCode: 0, stdout: "", stderr: "" };
    };
    await runJest(inv, exec, clock, { enabled: false, configFor: () => "" });
    expect(seen[0]?.args).not.toContain("--json");
    expect(seen[0]?.args).toContain("--reporters=default");
    expect(seen[0]?.args).toContain("--reporters=/rec/reporter.js");
    expect(seen[0]?.env?.CI_ONCE_RESULTS_FILE).toBe(path.join(work, "results.json"));
  });

  it("keeps a real failure failing", async () => {
    const { exec } = fakeJest(work, [
      { files: [file("b.test.ts", "failed")], exit: 1 },
      { files: [file("b.test.ts", "failed")], exit: 1 },
    ]);
    const out = await runJest(inv, exec, clock, { enabled: true, configFor: () => "/retry.cjs" });
    expect(out.flakyFiles).toEqual([]);
    expect(out.exitCode).toBe(1);
  });

  it("does not retry when disabled", async () => {
    const { exec, calls } = fakeJest(work, [{ files: [file("b.test.ts", "failed")], exit: 1 }]);
    const out = await runJest(inv, exec, clock, { enabled: false, configFor: () => "/retry.cjs" });
    expect(calls).toHaveLength(1);
    expect(out.exitCode).toBe(1);
  });

  it("throws when Jest writes no results", async () => {
    const exec: ExecFn = async () => ({ exitCode: 1, stdout: "", stderr: "config error" });
    fs.rmSync(path.join(work, "results.json"), { force: true });
    await expect(
      runJest(inv, exec, clock, { enabled: false, configFor: () => "" }),
    ).rejects.toThrow(/no results/);
  });
});

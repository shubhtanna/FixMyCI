// Spawns Jest with a generated config, parses its --json output and retries failed files once
// on recording runs (PLAN §6.8: a file that fails then passes is flaky and never reused).
import * as fs from "node:fs";
import * as path from "node:path";
import type {
  FileRecord,
  JestFileResult,
  TestCaseResult,
  TestStatus,
} from "../../core/src/contract.js";
import { type ExecFn, splitCommand } from "./exec.js";

export interface RecordingSetup {
  recordDir: string; // absolute; cleared before a full recording run
  preload: string; // absolute path of the recorder's preload.js
  baseEnv: string; // CI_ONCE_BASE_ENV
}

export interface JestInvocation {
  root: string;
  workDir: string;
  jestBin: string; // e.g. "npx jest" or "npx jest --maxWorkers=4"
  /** Flags from the user's test command (parseTestCommand), passed to every run. */
  extraArgs?: string[];
  configPath: string;
  processEnv: Record<string, string | undefined>;
  recording: RecordingSetup | null;
  /** The recorder's reporter.js: writes results without `--json` (which changes stdout). */
  reporter: string;
}

export interface JestPass {
  results: JestFileResult[];
  exitCode: number;
  wallMs: number;
}

export interface JestRunOutcome extends JestPass {
  flakyFiles: string[];
  records: FileRecord[];
}

export function recorderEnv(
  base: Record<string, string | undefined>,
  root: string,
  rec: RecordingSetup,
): Record<string, string | undefined> {
  const preload = `--require ${rec.preload}`;
  return {
    ...base,
    CI_ONCE_PROJECT_ROOT: root,
    CI_ONCE_RECORD_DIR: rec.recordDir,
    CI_ONCE_BASE_ENV: rec.baseEnv,
    // Append, so a user's own NODE_OPTIONS (memory limits, loaders) still apply.
    NODE_OPTIONS: base.NODE_OPTIONS ? `${base.NODE_OPTIONS} ${preload}` : preload,
  };
}

/** One Jest process. Throws if Jest wrote no readable results file. */
export async function runJestOnce(
  inv: JestInvocation,
  exec: ExecFn,
  clock: () => number,
): Promise<JestPass> {
  const outFile = path.join(inv.workDir, "results.json");
  fs.rmSync(outFile, { force: true });
  const { program, args } = splitCommand(inv.jestBin);
  const base = inv.recording
    ? recorderEnv(inv.processEnv, inv.root, inv.recording)
    : inv.processEnv;
  const env = { ...base, CI_ONCE_RESULTS_FILE: outFile };
  const started = clock();
  const res = await exec(
    program,
    [
      ...args,
      ...(inv.extraArgs ?? []),
      "--ci",
      "--reporters=default",
      `--reporters=${inv.reporter}`,
      "-c",
      inv.configPath,
    ],
    { cwd: inv.root, env, inherit: true },
  );
  const wallMs = clock() - started;
  if (!fs.existsSync(outFile)) {
    throw new Error(`Jest wrote no results (exit ${res.exitCode}): ${res.stderr.slice(-300)}`);
  }
  const results = parseJestJson(JSON.parse(fs.readFileSync(outFile, "utf8")), inv.root);
  return { results, exitCode: res.exitCode, wallMs };
}

/**
 * Runs Jest, then (when `retry`) re-runs each failed file once through `retryConfig`.
 * A file that passes on retry replaces its failed result and is reported as flaky.
 */
export async function runJest(
  inv: JestInvocation,
  exec: ExecFn,
  clock: () => number,
  retry: { enabled: boolean; configFor: (absFiles: string[]) => string },
): Promise<JestRunOutcome> {
  if (inv.recording) {
    fs.rmSync(inv.recording.recordDir, { recursive: true, force: true });
    fs.mkdirSync(inv.recording.recordDir, { recursive: true });
  }
  const first = await runJestOnce(inv, exec, clock);
  let results = first.results;
  let exitCode = first.exitCode;
  let wallMs = first.wallMs;
  const flakyFiles: string[] = [];
  const failed = results.filter((r) => r.status === "failed").map((r) => r.file);
  if (retry.enabled && failed.length > 0) {
    const configPath = retry.configFor(failed.map((f) => path.join(inv.root, f)));
    const second = await runJestOnce({ ...inv, configPath }, exec, clock);
    wallMs += second.wallMs;
    const byFile = new Map(second.results.map((r) => [r.file, r]));
    results = results.map((r) => {
      const again = byFile.get(r.file);
      if (r.status !== "failed" || !again) return r;
      if (again.status !== "failed") flakyFiles.push(r.file);
      return again;
    });
    // The job's exit follows the retry only when every original failure recovered and the
    // first run failed for no other reason than those test failures.
    const stillFailing = results.some((r) => r.status === "failed");
    exitCode = !stillFailing && second.exitCode === 0 ? 0 : first.exitCode || second.exitCode || 1;
  }
  return {
    results,
    exitCode,
    wallMs,
    flakyFiles,
    records: inv.recording ? readRecords(inv.recording.recordDir) : [],
  };
}

export function readRecords(dir: string): FileRecord[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as FileRecord);
}

/** Lists the current test files (repo-relative) with `jest --listTests --json`. */
export async function listTests(
  inv: Omit<JestInvocation, "recording">,
  exec: ExecFn,
): Promise<string[]> {
  const { program, args } = splitCommand(inv.jestBin);
  const res = await exec(program, [...args, "--listTests", "--json", "-c", inv.configPath], {
    cwd: inv.root,
    env: inv.processEnv,
  });
  if (res.exitCode !== 0) throw new Error(`jest --listTests failed (exit ${res.exitCode})`);
  const line = res.stdout
    .split("\n")
    .map((l) => l.trim())
    .reverse()
    .find((l) => l.startsWith("["));
  if (!line) throw new Error("jest --listTests printed no JSON list");
  const list: unknown = JSON.parse(line);
  if (!Array.isArray(list)) throw new Error("jest --listTests output is not a list");
  return list.map((p) => toRel(inv.root, String(p))).sort();
}

export function toRel(root: string, abs: string): string {
  return path.relative(root, abs).split(path.sep).join("/");
}

interface RawAssertion {
  ancestorTitles?: string[];
  title?: string;
  status?: string;
  duration?: number | null;
}
interface RawFile {
  name?: string;
  status?: string;
  message?: string;
  startTime?: number;
  endTime?: number;
  perfStats?: { runtime?: number };
  assertionResults?: RawAssertion[];
  testExecError?: unknown;
}

/** Parses Jest's --json output (Jest 30 shape) into JestFileResult[]. */
export function parseJestJson(json: unknown, root: string): JestFileResult[] {
  const files = (json as { testResults?: RawFile[] })?.testResults;
  if (!Array.isArray(files)) throw new Error("Jest results have no testResults");
  return files.map((f) => {
    if (!f.name) throw new Error("Jest result without a file name");
    const tests: TestCaseResult[] = (f.assertionResults ?? []).map((a) => ({
      name: [...(a.ancestorTitles ?? []), a.title ?? ""].join(" › "),
      status: mapStatus(a.status),
      durationMs: a.duration ?? 0,
    }));
    let status: TestStatus;
    if (f.status === "failed" || f.testExecError || tests.some((t) => t.status === "failed"))
      status = "failed";
    else if (tests.length > 0 && tests.every((t) => t.status === "skipped")) status = "skipped";
    else if (tests.length === 0)
      status = "failed"; // a file with no tests cannot be a pass
    else status = "passed";
    const durationMs =
      f.perfStats?.runtime ?? (f.endTime && f.startTime ? Math.max(0, f.endTime - f.startTime) : 0);
    return {
      file: toRel(root, f.name),
      status,
      durationMs,
      tests,
      failureMessage: status === "failed" ? f.message || "failed" : null,
    };
  });
}

function mapStatus(s: string | undefined): TestStatus {
  if (s === "passed") return "passed";
  if (s === "failed") return "failed";
  return "skipped"; // pending, todo, skipped, disabled, focused-out
}

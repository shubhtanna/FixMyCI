// The interfaces between CI ONCE's parts. Written before the parallel build so core, runner
// and Action could be built at the same time. Change a signature here only together with
// every caller.
//
// Ownership: packages/core (pure: schemas, fingerprints, selection, baseline building),
// packages/runner (side effects: Jest processes, files, receipt rendering, local cache),
// src/ (GitHub wiring: inputs, events, @actions/cache, artifacts, outputs).

import type { FileRecord } from "../../jest-recorder/src/record.js";

export type { FileRecord };

// ---------------------------------------------------------------- environment -------------

export interface EnvInfo {
  os: string; // process.platform
  arch: string; // process.arch
  node: string; // major.minor, e.g. "22.23"
  jest: string; // major, e.g. "30"
  runnerImage: string | null; // `${ImageOS}/${ImageVersion}` on GitHub runners, else null
  matrix: Record<string, unknown>; // the job's matrix values; {} when not a matrix job
  /** Signature of the parsed test command (flags, env, config path); set by the runner. */
  jestCommand?: string;
}

// --------------------------------------------------------------- Jest results -------------

export type TestStatus = "passed" | "failed" | "skipped";

export interface TestCaseResult {
  name: string; // full name: describe blocks and title joined with " › "
  status: TestStatus;
  durationMs: number;
}

/** One test file's outcome, parsed from Jest's --json output. Paths are repo-relative, "/". */
export interface JestFileResult {
  file: string;
  status: TestStatus; // "skipped" when every test in it was skipped
  durationMs: number;
  tests: TestCaseResult[];
  failureMessage: string | null;
}

// ------------------------------------------------------------------- baseline --------------
// The zod schema in packages/core/src/schema.ts must accept exactly these shapes.

export const SCHEMA_VERSION = 1 as const;

export interface TestFileBaseline {
  status: TestStatus;
  durationMs: number;
  tests: TestCaseResult[];
  /** Repo-relative path -> content hash (sha256 hex) of every input, widened. */
  inputs: Record<string, string>;
  /** Repo-relative directory -> hash of its sorted entry names (negative dependencies, A1). */
  listedDirs: Record<string, string>;
  /**
   * Env key -> recorded value. Raw only for TZ, CI, NODE_ENV, LANG; every other key is
   * "sha256:" + sha256(salt + "\0" + value), with absence written as value "\u0000unset".
   * Secret-like keys are never stored (the file is tainted instead).
   */
  envKeys: Record<string, string>;
  /** Why the file can never be reused, or null. */
  tainted: string | null;
  flaky: boolean;
  /** Consecutive clean baseline passes on the same fingerprint (flaky files need 3). */
  cleanStreak: number;
  /** Test or inputs call Date / Math.random / crypto.randomUUID: record expires in 24 h (A3). */
  nondeterministic: boolean;
  fingerprint: string;
  recordedAtCommit: string;
  recordedAtTime: string; // ISO
  /** Times this record has been reused since it was recorded; capped at 20 (A3). */
  reuseCount: number;
}

export interface Baseline {
  schemaVersion: typeof SCHEMA_VERSION;
  repo: string;
  commit: string;
  createdAt: string; // ISO; baselines older than 7 days are not used (A3)
  envKey: string;
  env: EnvInfo;
  salt: string; // random hex, made per baseline; values are never stored raw (A2)
  /** Repo-relative path -> hash, for every global input (PLAN §6.4). */
  globalInputs: Record<string, string>;
  testFiles: Record<string, TestFileBaseline>;
  /** Shadow-mode history, for the "enforce after 7 days / 20 runs with 0 escapes" rule (B7). */
  shadow: { firstRunAt: string; runs: number; escapes: number };
  /**
   * Added by core (A1): every repo directory -> hash of its sorted module-file and
   * subdirectory names. Lets select() notice a file added, deleted or renamed in a directory
   * no test file lists; such a change forces a full run. Missing => full run.
   */
  repoDirs?: Record<string, string>;
}

// ------------------------------------------------------------------ selection --------------

export type RunReason =
  | { kind: "new" }
  | { kind: "changed"; paths: string[] }
  | { kind: "dir-changed"; dirs: string[] } // a file was added, deleted or renamed (A1)
  | { kind: "env-changed"; keys: string[] }
  | { kind: "tainted"; why: string }
  | { kind: "flaky" }
  | { kind: "not-passed" }
  | { kind: "expired"; why: string } // TTL, 24 h nondeterminism, or reuse cap
  | { kind: "sampled" }; // the 5% shadow sample (A4); runs although it would be reusable

export interface ReuseEntry {
  file: string;
  fingerprint: string;
  baselineCommit: string;
  inputsCompared: number;
}

export interface Selection {
  /** null when selection happened; otherwise why everything runs. */
  fullRunReason: string | null;
  run: { file: string; reason: RunReason }[];
  reuse: ReuseEntry[];
  /** Milliseconds spent selecting (reported, A5). */
  selectionMs: number;
}

// ----------------------------------------------------------------- core API ---------------
// Implemented in packages/core/src (pure: all file access goes through the FileSystem / hash
// functions passed in, so tests can use an in-memory tree).

export interface RepoView {
  root: string; // absolute
  /** Content hash of a repo-relative file, or null if it does not exist. Cached per run. */
  hashFile(rel: string): string | null;
  /** Hash of a repo-relative directory's sorted entry names, or null if it does not exist. */
  hashDir(rel: string): string | null;
  /** Repo-relative paths of every file matching the global-input rules (PLAN §6.4). */
  globalInputFiles(extraPatterns: string[]): string[];
  readText(rel: string): string | null;
  /**
   * Added by core (A1): every directory under the root (excluding node_modules, .git and
   * .ci-once) -> hash of its sorted module-file and subdirectory names. When absent, select()
   * cannot detect added files and falls back to a full run.
   */
  scanDirs?(): Record<string, string>;
  /** Added by core (A1): entry names of a directory ("/" suffix for subdirectories). */
  listDir?(rel: string): string[] | null;
}

export interface SelectArgs {
  baseline: Baseline | null;
  repo: RepoView;
  /** Current test files from `jest --listTests`, repo-relative. */
  testFiles: string[];
  envKey: string;
  processEnv: Record<string, string | undefined>;
  extraGlobalPatterns: string[];
  now: Date;
  /** Fraction of reusable files to sample (A4); 0 in shadow mode. Deterministic given seed. */
  sampleRate: number;
  sampleSeed: string;
}

export interface BuildBaselineArgs {
  previous: Baseline | null;
  repo: RepoView;
  repoName: string;
  commit: string;
  env: EnvInfo;
  envKey: string;
  records: FileRecord[]; // from the recorder, for files that ran in this job
  results: JestFileResult[]; // fresh results, including retry information below
  /** Files that failed then passed on the single retry in this job (flaky). */
  flakyFiles: string[];
  /** Files reused this job: their records carry forward with reuseCount + 1. */
  reused: string[];
  processEnv: Record<string, string | undefined>;
  now: Date;
}

export interface CoreApi {
  computeEnvKey(env: EnvInfo, schemaMajor: number): string;
  select(args: SelectArgs): Selection;
  buildBaseline(args: BuildBaselineArgs): Baseline;
  /** Validates untrusted JSON (from the cache). Throws on anything unknown or malformed. */
  parseBaseline(json: unknown): Baseline;
}

// ------------------------------------------------------------- run outcome ----------------

export type Mode = "shadow" | "enforce" | "full" | "audit";

export interface RunReport {
  mode: Mode;
  fellBack: boolean;
  reason: string; // top reason shown in the receipt
  testFiles: { total: number; run: number; reused: number };
  tests: { total: number; run: number; reused: number };
  wallMs: number; // measured wall-clock of this CI ONCE step
  fullRunEstimateMs: number; // sum of baseline durations of every file (estimate)
  /** Billed-minute estimate: GitHub rounds each job up to a whole minute. */
  billedMinutesSavedEstimate: number;
  dollarsSavedEstimate: number; // at the published per-minute rate for the runner
  escapes: number; // shadow/audit/sample: tests that failed but selection would have reused
  sampled: number;
  selectionMs: number;
  baseline: { commit: string; createdAt: string } | null;
  failedTests: number;
  passed: boolean;
}

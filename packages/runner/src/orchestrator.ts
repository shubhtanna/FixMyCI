// runOnce: one CI ONCE step from envKey to receipt. Every path that is not certain ends in a
// full run; any exception runs the user's own test command (PLAN §6.10).
import * as fs from "node:fs";
import * as path from "node:path";
import {
  type Baseline,
  type CoreApi,
  type EnvInfo,
  type JestFileResult,
  type Mode,
  type RepoView,
  type RunReport,
  SCHEMA_VERSION,
  type Selection,
} from "../../core/src/contract.js";
import { createRepoView, detectUnsupported } from "../../core/src/index.js";
import { createJestDriver, type JestDriver } from "./driver.js";
import type { ExecFn } from "./exec.js";
import { UnsupportedConfigError } from "./jest-config.js";
import type { JestRunOutcome } from "./jest-run.js";
import { ageOf, LINUX_RATE_USD_PER_MIN, renderReceipt, shouldSuggestEnforce } from "./receipt.js";
import { buildProof, buildReport, parallelFactor, topReason } from "./report.js";
import type { BaselineStore } from "./store.js";

export interface RunOptions {
  root: string;
  mode: Mode;
  testCommand: string;
  jestBin: string;
  /** A push to the default branch: always a full recorded run; the only run that saves. */
  trusted: boolean;
  /** The ci-once:full label or [ci full] in the commit message. */
  forceFull: boolean;
  extraGlobalPatterns: string[];
  repoName: string;
  commit: string;
  /** Fraction of reusable files re-run as a check in enforce mode (A4). Default 0.05. */
  sampleRate?: number;
  outDir: string; // receipt.md, report.json, proof.json go here
  /** USD per minute; null if unknown for this runner. Default: standard Linux x64. */
  ratePerMinute?: number | null;
}

export interface RunDeps {
  core: CoreApi;
  store: BaselineStore;
  exec: ExecFn;
  /** Defaults to the real driver (generated configs + spawned Jest). */
  jest?: JestDriver | (() => Promise<JestDriver>);
  /** Defaults to core's createRepoView over opts.root. */
  repo?: RepoView;
  env: EnvInfo;
  processEnv: Record<string, string | undefined>;
  now: () => Date;
  /** Monotonic ms; defaults to performance.now(). */
  clock?: () => number;
  log: ((msg: string) => void) | { info: (msg: string) => void };
}

interface Ctx extends Omit<RunDeps, "jest" | "repo" | "clock" | "log"> {
  repo: RepoView;
  clock: () => number;
  log: (msg: string) => void;
}

interface Outcome {
  fresh: JestFileResult[];
  passed: boolean;
  reused: string[];
  sel: Selection | null;
  escapes: number;
  sampled: number;
  reason: string;
  flaky: string[];
  fellBack: boolean;
  warnings: string[];
}

export interface RunResult {
  report: RunReport;
  receipt: string; // markdown for the job summary / PR comment
}

/** Runs one CI ONCE step. Writes receipt.md, report.json and proof.json into opts.outDir. */
export async function runOnce(opts: RunOptions, rawDeps: RunDeps): Promise<RunResult> {
  const clock = rawDeps.clock ?? (() => performance.now());
  const rawLog = rawDeps.log;
  const log = typeof rawLog === "function" ? rawLog : (m: string) => rawLog.info(m);
  let deps: Ctx = { ...rawDeps, clock, log, repo: rawDeps.repo ?? createRepoView(opts.root) };
  const started = clock();
  const rate = opts.ratePerMinute === undefined ? LINUX_RATE_USD_PER_MIN : opts.ratePerMinute;
  let baseline: Baseline | null = null;
  let testFiles: string[] = [];
  let out: Outcome;
  try {
    const envKey = deps.core.computeEnvKey(deps.env, SCHEMA_VERSION);
    const note = await loadBaseline(opts, deps, envKey).then((r) => {
      baseline = r.baseline;
      return r.note;
    });
    const jest =
      typeof rawDeps.jest === "function"
        ? await rawDeps.jest()
        : (rawDeps.jest ??
          (await createJestDriver({
            root: opts.root,
            workDir: path.join(opts.root, ".ci-once"),
            jestBin: opts.jestBin,
            processEnv: deps.processEnv,
            exec: deps.exec,
            clock,
          })));
    if (!rawDeps.repo)
      deps = { ...deps, repo: createRepoView(opts.root, { jestConfig: jest.config }) };
    const unsupported = detectUnsupported({
      packageJson: readJson(path.join(opts.root, "package.json")),
      jestConfig: jest.config,
      testCommand: opts.testCommand,
      pnpmWorkspace: fs.existsSync(path.join(opts.root, "pnpm-workspace.yaml")),
    });
    if (unsupported) throw new UnsupportedConfigError(unsupported);
    testFiles = await jest.listTests();
    out = await decide(opts, deps, jest, envKey, baseline, testFiles, note);
    if (note === UNREADABLE) {
      // PLAN §6.10: a corrupt baseline or unknown schema is a fall-back (everything ran, and
      // the receipt says why). A missing baseline on a first run is a normal full run.
      out = {
        ...out,
        fellBack: true,
        reason: out.reason.includes(UNREADABLE) ? out.reason : `${UNREADABLE}; ${out.reason}`,
      };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const reason =
      err instanceof UnsupportedConfigError
        ? `unsupported setup: ${msg}`
        : `internal error: ${msg}`;
    deps.log(`CI ONCE: ${reason}; running the full test command`);
    out = await fallback(opts, deps, reason);
  }
  const wallMs = deps.clock() - started;
  const b = baseline as Baseline | null;
  const report = buildReport({
    mode: opts.mode,
    fellBack: out.fellBack,
    reason: out.reason,
    testFiles,
    fresh: out.fresh,
    reused: out.reused,
    baseline: b,
    wallMs,
    escapes: out.escapes,
    sampled: out.sampled,
    selectionMs: out.sel?.selectionMs ?? 0,
    passed: out.passed,
    ratePerMinute: rate,
  });
  const wouldReuseFiles = out.reused.length === 0 ? (out.sel?.reuse.map((r) => r.file) ?? []) : [];
  const wouldReuseMs = wouldReuseFiles.reduce((n, f) => n + (b?.testFiles[f]?.durationMs ?? 0), 0);
  const receipt = renderReceipt({
    report,
    wouldReuse: wouldReuseFiles.length,
    baselineAge: b ? ageOf(b.createdAt, deps.now()) : null,
    ratePerMinute: rate,
    suggestEnforce:
      opts.mode === "shadow" &&
      !out.fellBack &&
      shouldSuggestEnforce(b?.shadow ?? null, deps.now(), out.escapes),
    enforceEstimateMs:
      wouldReuseFiles.length > 0
        ? Math.max(0, wallMs - wouldReuseMs * parallelFactor(wallMs, out.fresh))
        : null,
    flakyFiles: out.flaky,
    warnings: out.warnings,
  });
  fs.mkdirSync(opts.outDir, { recursive: true });
  fs.writeFileSync(path.join(opts.outDir, "receipt.md"), receipt);
  fs.writeFileSync(path.join(opts.outDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const proof = buildProof(opts.mode, opts.commit, b, out.sel, out.reused.length > 0);
  fs.writeFileSync(path.join(opts.outDir, "proof.json"), `${JSON.stringify(proof, null, 2)}\n`);
  return { report, receipt };
}

function readJson(file: string): unknown {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

const UNREADABLE = "baseline unreadable";

async function loadBaseline(
  opts: RunOptions,
  deps: Ctx,
  envKey: string,
): Promise<{ baseline: Baseline | null; note: string }> {
  try {
    const stored = await deps.store.load(envKey);
    if (!stored)
      return { baseline: null, note: "no baseline for this environment yet (first run)" };
    return { baseline: deps.core.parseBaseline(stored.baseline), note: "" };
  } catch (err) {
    deps.log(`CI ONCE: baseline unreadable (${String(err)}); treating as none`);
    void opts;
    return { baseline: null, note: UNREADABLE };
  }
}

async function decide(
  opts: RunOptions,
  deps: Ctx,
  jest: JestDriver,
  envKey: string,
  baseline: Baseline | null,
  testFiles: string[],
  note: string,
): Promise<Outcome> {
  const select = (sampleRate: number): Selection | null =>
    baseline
      ? deps.core.select({
          baseline,
          repo: deps.repo,
          testFiles,
          envKey,
          processEnv: deps.processEnv,
          extraGlobalPatterns: opts.extraGlobalPatterns,
          now: deps.now(),
          sampleRate,
          sampleSeed: opts.commit,
        })
      : null;

  // Full-run modes: trusted push (B7), forced, full, shadow, audit. Shadow and audit also
  // compute what selection would have done and count escapes.
  if (opts.trusted || opts.forceFull || opts.mode !== "enforce") {
    const run = await jest.run(null, { record: opts.trusted, retry: opts.trusted });
    const compare = opts.mode === "shadow" || opts.mode === "audit";
    const sel = compare ? select(0) : null;
    const escapes = sel ? countEscapes(sel, run.results) : 0;
    const passed = jobPassed(run, testFiles);
    const warnings: string[] = [];
    if (escapes > 0 && (opts.mode === "audit" || opts.trusted)) await deps.store.invalidate(envKey);
    if (opts.trusted && passed && escapes === 0) {
      const w = await saveBaseline(opts, deps, envKey, baseline, run);
      if (w) warnings.push(w);
    }
    const why = opts.trusted
      ? "push to the default branch always runs everything and records a new baseline"
      : opts.forceFull
        ? "full run requested (label or [ci full])"
        : opts.mode === "full"
          ? "mode: full"
          : topReason(sel, note || "no baseline");
    const loud =
      escapes > 0
        ? `ESCAPE: ${escapes} test file(s) failed that selection would have reused; baseline invalidated. `
        : "";
    return {
      fresh: run.results,
      passed,
      reused: [],
      sel,
      escapes,
      sampled: 0,
      reason: loud + why,
      flaky: run.flakyFiles,
      fellBack: false,
      warnings,
    };
  }

  // Enforce.
  const sel = select(opts.sampleRate ?? 0.05);
  if (!sel || sel.fullRunReason) {
    const run = await jest.run(null, { record: false, retry: false });
    return {
      fresh: run.results,
      passed: jobPassed(run, testFiles),
      reused: [],
      sel,
      escapes: 0,
      sampled: 0,
      reason: sel?.fullRunReason ?? note,
      flaky: [],
      fellBack: false,
      warnings: [],
    };
  }
  const runFiles = sel.run.map((r) => r.file);
  const sampledFiles = sel.run.filter((r) => r.reason.kind === "sampled").map((r) => r.file);
  const run: JestRunOutcome =
    runFiles.length > 0
      ? await jest.run(runFiles, { record: false, retry: false })
      : { results: [], exitCode: 0, wallMs: 0, flakyFiles: [], records: [] };
  const missing = runFiles.filter((f) => !run.results.some((r) => r.file === f));
  if (missing.length > 0)
    throw new Error(`Jest did not run selected files: ${missing.slice(0, 3).join(", ")}`);
  const mismatches = sampledFiles.filter((f) => {
    const fresh = run.results.find((r) => r.file === f);
    return fresh?.status !== baseline?.testFiles[f]?.status;
  });
  if (mismatches.length > 0) {
    // A4: a reusable file did not reproduce its recorded result. Nothing reused can be trusted.
    await deps.store.invalidate(envKey);
    const reason = `sampled reuse mismatch in ${mismatches.join(", ")}; baseline invalidated and the full suite ran`;
    deps.log(`CI ONCE: ${reason}`);
    const fb = await fallback(opts, deps, reason);
    return { ...fb, escapes: mismatches.length, sampled: sampledFiles.length, sel };
  }
  return {
    fresh: run.results,
    passed: jobPassed(run, runFiles),
    reused: sel.reuse.map((r) => r.file),
    sel,
    escapes: 0,
    sampled: sampledFiles.length,
    reason: topReason(sel, note),
    flaky: [],
    fellBack: false,
    warnings: [],
  };
}

/** Files selection would have reused whose fresh full-run result is a failure. */
export function countEscapes(sel: Selection, results: JestFileResult[]): number {
  const failed = new Set(results.filter((r) => r.status === "failed").map((r) => r.file));
  return sel.reuse.filter((r) => failed.has(r.file)).length;
}

/** Green only if Jest exited 0, nothing failed, and every expected file produced a result. */
function jobPassed(run: JestRunOutcome, expected: string[]): boolean {
  const seen = new Set(run.results.map((r) => r.file));
  return (
    run.exitCode === 0 &&
    run.results.every((r) => r.status !== "failed") &&
    expected.every((f) => seen.has(f))
  );
}

async function saveBaseline(
  opts: RunOptions,
  deps: Ctx,
  envKey: string,
  previous: Baseline | null,
  run: JestRunOutcome,
): Promise<string | null> {
  const now = deps.now();
  const built = deps.core.buildBaseline({
    previous,
    repo: deps.repo,
    repoName: opts.repoName,
    commit: opts.commit,
    env: deps.env,
    envKey,
    records: run.records,
    results: run.results,
    flakyFiles: run.flakyFiles,
    reused: [],
    processEnv: deps.processEnv,
    now,
  });
  const prev = previous?.shadow;
  const isShadow = opts.mode === "shadow" ? 1 : 0;
  const shadow = prev
    ? { firstRunAt: prev.firstRunAt, runs: prev.runs + isShadow, escapes: prev.escapes }
    : { firstRunAt: now.toISOString(), runs: isShadow, escapes: 0 };
  return deps.store.save(envKey, { ...built, shadow });
}

async function fallback(opts: RunOptions, deps: Ctx, reason: string): Promise<Outcome> {
  let passed = false;
  try {
    const res = await deps.exec(opts.testCommand, [], {
      cwd: opts.root,
      env: deps.processEnv,
      shell: true,
      inherit: true,
    });
    passed = res.exitCode === 0;
  } catch (err) {
    deps.log(`CI ONCE: test command could not start: ${String(err)}`);
  }
  return {
    fresh: [],
    passed,
    reused: [],
    sel: null,
    escapes: 0,
    sampled: 0,
    reason,
    flaky: [],
    fellBack: true,
    warnings: [],
  };
}

// The decision half of runOnce: which files run, what is reused, when a baseline is saved,
// and the fall-back to the user's own test command. Split from orchestrator.ts for size.
import type { Baseline, JestFileResult, RepoView, Selection } from "../../core/src/contract.js";
import type { JestDriver } from "./driver.js";
import type { JestRunOutcome } from "./jest-run.js";
import type { RunDeps, RunOptions } from "./orchestrator.js";
import { topReason } from "./report.js";

export interface Ctx extends Omit<RunDeps, "jest" | "repo" | "clock" | "log"> {
  /** The env as given, before the command's own assignments; the fallback runs with it. */
  rawProcessEnv?: Record<string, string | undefined>;
  repo: RepoView;
  clock: () => number;
  log: (msg: string) => void;
}

export interface Outcome {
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

export const UNREADABLE = "baseline unreadable";

export async function loadBaseline(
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

export async function decide(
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

export async function fallback(opts: RunOptions, deps: Ctx, reason: string): Promise<Outcome> {
  let passed = false;
  try {
    const res = await deps.exec(opts.testCommand, [], {
      cwd: opts.root,
      env: deps.rawProcessEnv ?? deps.processEnv,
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

// Builds RunReport and proof.json from what happened in the run. Pure.
import type {
  Baseline,
  JestFileResult,
  Mode,
  RunReason,
  RunReport,
  Selection,
} from "../../core/src/contract.js";
import { billedMinutesSaved, dollars } from "./receipt.js";

export interface ReportInput {
  mode: Mode;
  fellBack: boolean;
  reason: string;
  testFiles: string[]; // every current test file
  fresh: JestFileResult[];
  /** Files actually reused this run (enforce only). */
  reused: string[];
  baseline: Baseline | null;
  wallMs: number;
  escapes: number;
  sampled: number;
  selectionMs: number;
  passed: boolean;
  ratePerMinute: number | null;
}

export function buildReport(i: ReportInput): RunReport {
  const freshTests = i.fresh.reduce((n, r) => n + r.tests.length, 0);
  const reusedTests = i.reused.reduce(
    (n, f) => n + (i.baseline?.testFiles[f]?.tests.length ?? 0),
    0,
  );
  const reusedMs = i.reused.reduce((n, f) => n + (i.baseline?.testFiles[f]?.durationMs ?? 0), 0);
  // Estimate of a full run: what this run took plus the recorded time of every reused file,
  // scaled by this run's wall-clock per summed file duration (Jest runs files in parallel, so
  // summed durations alone overstate; measured on Orange: 9m 24s summed vs a 2m 09s full run).
  const fullRunEstimateMs = i.wallMs + reusedMs * parallelFactor(i.wallMs, i.fresh);
  const billed = i.fellBack ? 0 : billedMinutesSaved(fullRunEstimateMs, i.wallMs);
  return {
    mode: i.mode,
    fellBack: i.fellBack,
    reason: i.reason,
    testFiles: {
      total: i.fellBack ? i.fresh.length : i.testFiles.length,
      run: i.fresh.length,
      reused: i.reused.length,
    },
    tests: { total: freshTests + reusedTests, run: freshTests, reused: reusedTests },
    wallMs: i.wallMs,
    fullRunEstimateMs,
    billedMinutesSavedEstimate: billed,
    dollarsSavedEstimate: i.ratePerMinute === null ? 0 : dollars(billed, i.ratePerMinute),
    escapes: i.escapes,
    sampled: i.sampled,
    selectionMs: i.selectionMs,
    baseline: i.baseline ? { commit: i.baseline.commit, createdAt: i.baseline.createdAt } : null,
    failedTests: i.fresh.reduce(
      (n, r) => n + r.tests.filter((t) => t.status === "failed").length,
      0,
    ),
    passed: i.passed,
  };
}

/** Wall-clock per summed file duration in this run, capped at 1; 1 when nothing ran. */
export function parallelFactor(wallMs: number, fresh: JestFileResult[]): number {
  const sum = fresh.reduce((n, r) => n + r.durationMs, 0);
  return sum > 0 ? Math.min(1, wallMs / sum) : 1;
}

export function reasonText(r: RunReason): string {
  switch (r.kind) {
    case "new":
      return "new";
    case "changed":
      return `changed: ${r.paths.join(", ")}`;
    case "dir-changed":
      return `dir-changed: ${r.dirs.join(", ")}`;
    case "env-changed":
      return `env-changed: ${r.keys.join(", ")}`;
    case "tainted":
      return `tainted: ${r.why}`;
    case "expired":
      return `expired: ${r.why}`;
    default:
      return r.kind;
  }
}

/** One line for the receipt: the most common reason tests ran. */
export function topReason(sel: Selection | null, fallback: string): string {
  if (!sel) return fallback;
  if (sel.fullRunReason) return sel.fullRunReason;
  if (sel.run.length === 0) return "nothing a test depends on changed";
  const counts = new Map<string, number>();
  for (const { reason } of sel.run) {
    const keys =
      reason.kind === "changed"
        ? reason.paths.map((p) => `${p} changed`)
        : reason.kind === "dir-changed"
          ? reason.dirs.map((d) => `files added or removed in ${d}/`)
          : [reasonText(reason)];
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const [top, n] = [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0] ?? ["", 0];
  return `${top} (${n} file${n === 1 ? "" : "s"})`;
}

export interface Proof {
  mode: Mode;
  commit: string;
  baselineCommit: string | null;
  fullRunReason: string | null;
  reused: { path: string; baselineCommit: string; fingerprint: string; inputsCompared: number }[];
  /** Shadow/audit: what selection would have reused (nothing was actually reused). */
  wouldReuse: { path: string; fingerprint: string }[];
  run: { path: string; reason: string }[];
}

export function buildProof(
  mode: Mode,
  commit: string,
  baseline: Baseline | null,
  sel: Selection | null,
  actuallyReused: boolean,
): Proof {
  const reuse = sel?.reuse ?? [];
  return {
    mode,
    commit,
    baselineCommit: baseline?.commit ?? null,
    fullRunReason: sel ? sel.fullRunReason : "no selection (full run)",
    reused: actuallyReused
      ? reuse.map((r) => ({
          path: r.file,
          baselineCommit: r.baselineCommit,
          fingerprint: r.fingerprint,
          inputsCompared: r.inputsCompared,
        }))
      : [],
    wouldReuse: actuallyReused
      ? []
      : reuse.map((r) => ({ path: r.file, fingerprint: r.fingerprint })),
    run: (sel?.run ?? []).map((r) => ({ path: r.file, reason: reasonText(r.reason) })),
  };
}

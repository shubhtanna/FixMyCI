// The receipt (job summary, add-on B8). Short on purpose: the user sees a one-line install,
// this receipt, and a one-line flip to enforce.
//
// Billing: "GitHub rounds the minutes and partial minutes each job uses up to the nearest whole
// minute." Standard Linux 2-core (x64) runner, SKU actions_linux: $0.006 per minute.
// Source: https://raw.githubusercontent.com/github/docs/main/content/billing/reference/actions-runner-pricing.md
// and data/reusables/billing/actions-standard-runner-prices.md, read 2026-12-19.
import type { Mode, RunReport } from "../../core/src/contract.js";

export const LINUX_RATE_USD_PER_MIN = 0.006;
export const PROOF_ARTIFACT = "ci-once-proof";

/** Billed minutes saved, rounding each job up to a whole minute as GitHub bills. Never < 0. */
export function billedMinutesSaved(fullEstimateMs: number, actualMs: number): number {
  const ceilMin = (ms: number) => Math.ceil(Math.max(0, ms) / 60_000);
  return Math.max(0, ceilMin(fullEstimateMs) - ceilMin(actualMs));
}

export function dollars(minutes: number, rate: number): number {
  return Math.round(minutes * rate * 1000) / 1000;
}

export function formatDuration(ms: number): string {
  const s = Math.round(Math.max(0, ms) / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
}

export interface ShadowHistory {
  firstRunAt: string;
  runs: number;
  escapes: number;
}

/** B7: suggest enforce only after >= 7 days and >= 20 shadow runs with 0 escapes. */
export function shouldSuggestEnforce(
  h: ShadowHistory | null,
  now: Date,
  escapesNow: number,
): boolean {
  if (!h || escapesNow > 0 || h.escapes > 0) return false;
  const days = (now.getTime() - Date.parse(h.firstRunAt)) / 86_400_000;
  return days >= 7 && h.runs >= 20;
}

export interface ReceiptInput {
  report: RunReport;
  /** Shadow/audit: how many files selection would have reused. */
  wouldReuse: number;
  baselineAge: string | null; // e.g. "2 hours ago"
  ratePerMinute: number | null; // null: rate unknown for this runner
  suggestEnforce: boolean;
  /** Shadow/audit: this run's wall-clock minus the would-be-reused files' durations. */
  enforceEstimateMs: number | null;
  flakyFiles: string[];
  warnings: string[];
}

export function renderReceipt(r: ReceiptInput): string {
  const rep = r.report;
  const lines: string[] = [];
  const icon = rep.passed ? "✅" : "❌";
  if (rep.fellBack) {
    lines.push(`CI ONCE ran the full suite: ${rep.reason}. ${icon}`);
  } else if (rep.mode === "shadow" || rep.mode === "audit") {
    const label = rep.mode === "shadow" ? "shadow" : "audit";
    lines.push(
      `CI ONCE ${icon} ${label}: ran all ${rep.testFiles.total} test files · would reuse ${r.wouldReuse} of ${rep.testFiles.total} test files, escapes ${rep.escapes}`,
    );
  } else {
    lines.push(
      `CI ONCE ${icon}  ${rep.testFiles.run} of ${rep.testFiles.total} test files run · ${rep.testFiles.reused} reused · ${rep.tests.run} of ${rep.tests.total} tests run`,
    );
  }
  lines.push(timeLine(rep, r.enforceEstimateMs));
  if (rep.billedMinutesSavedEstimate > 0 || modeSaves(rep.mode)) {
    const money =
      r.ratePerMinute === null
        ? "dollar rate unknown for this runner"
        : `about $${rep.dollarsSavedEstimate.toFixed(3)} at $${r.ratePerMinute}/min`;
    lines.push(
      `Billed: about ${rep.billedMinutesSavedEstimate} min saved (estimate, each job rounded up to a whole minute) · ${money}`,
    );
  }
  if (rep.baseline) {
    lines.push(
      `Baseline: ${rep.baseline.commit.slice(0, 7)}, recorded ${r.baselineAge ?? rep.baseline.createdAt}`,
    );
  }
  if (!rep.fellBack) lines.push(`Why tests ran: ${rep.reason}`);
  if (rep.sampled > 0 || rep.escapes > 0) {
    lines.push(
      `Escapes: ${rep.escapes}${rep.sampled > 0 ? ` (${rep.sampled} reused files re-run as a check)` : ""}`,
    );
  }
  if (r.flakyFiles.length > 0) {
    lines.push(`Flaky (failed, then passed on retry; never reused): ${r.flakyFiles.join(", ")}`);
  }
  for (const w of r.warnings) lines.push(`Warning: ${w}`);
  lines.push(`Proof: download the ${PROOF_ARTIFACT} artifact to check every reuse`);
  if (r.suggestEnforce) {
    lines.push(
      "Ready to save time: 7+ days and 20+ shadow runs with 0 escapes. Add `mode: enforce`.",
    );
  }
  return `${lines.join("\n")}\n`;
}

function modeSaves(mode: Mode): boolean {
  return mode === "enforce";
}

function timeLine(rep: RunReport, enforceEstimateMs: number | null): string {
  const est = formatDuration(rep.fullRunEstimateMs);
  const saved = Math.max(0, rep.fullRunEstimateMs - rep.wallMs);
  if (rep.mode === "enforce" && !rep.fellBack) {
    return `Time: ${formatDuration(rep.wallMs)}  (full run estimate: ${est} · about ${formatDuration(saved)} saved)`;
  }
  if (enforceEstimateMs !== null && !rep.fellBack) {
    return `Time: ${formatDuration(rep.wallMs)}  (with enforce, estimate: ${formatDuration(enforceEstimateMs)})`;
  }
  return `Time: ${formatDuration(rep.wallMs)}`;
}

/** "3 hours ago" style age, for the baseline line. */
export function ageOf(iso: string, now: Date): string {
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000));
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} hours ago`;
  return `${Math.round(hours / 24)} days ago`;
}

// Outputs, job summary, proof artifact and the optional PR comment (add-on B8).
// Every function here is best effort: publishing problems are warnings, never job failures.

import type { RunReport } from "../packages/core/src/contract.js";

export const COMMENT_MARKER = "<!-- ci-once-receipt -->";

export function outputsFor(r: RunReport): Record<string, string> {
  return {
    "test-files-run": String(r.testFiles.run),
    "test-files-reused": String(r.testFiles.reused),
    "tests-run": String(r.tests.run),
    "tests-reused": String(r.tests.reused),
    "estimated-minutes-saved": String(r.billedMinutesSavedEstimate),
    "fell-back": String(r.fellBack),
    reason: r.reason,
    escapes: String(r.escapes),
    mode: r.mode,
  };
}

function mins(ms: number): string {
  return `${(ms / 60000).toFixed(1)} min`;
}

/** Minimal receipt, used when the runner's own renderer is not available or failed. */
export function basicReceipt(r: RunReport, proofUrl: string | null): string {
  const lines = [
    `## CI ONCE receipt (${r.mode}${r.fellBack ? ", fell back" : ""})`,
    "",
    `**${r.passed ? "Passed" : "Failed"}**: ${r.reason}`,
    "",
    "| | Ran | Reused | Total |",
    "|---|---|---|---|",
    `| Test files | ${r.testFiles.run} | ${r.testFiles.reused} | ${r.testFiles.total} |`,
    `| Tests | ${r.tests.run} | ${r.tests.reused} | ${r.tests.total} |`,
    "",
    `Wall-clock: ${mins(r.wallMs)} (full run estimate ${mins(r.fullRunEstimateMs)}). ` +
      `Estimated billed minutes saved: ${r.billedMinutesSavedEstimate} ` +
      `(about $${r.dollarsSavedEstimate.toFixed(2)}, estimate). Escapes: ${r.escapes}.`,
  ];
  if (proofUrl) lines.push("", `Proof: [ci-once-proof artifact](${proofUrl})`);
  return lines.join("\n");
}

export interface CommentApi {
  list(): Promise<{ id: number; body?: string | null }[]>;
  create(body: string): Promise<void>;
  update(id: number, body: string): Promise<void>;
}

/** Create or update the single receipt comment, found by its HTML marker. */
export async function upsertComment(
  api: CommentApi,
  receipt: string,
): Promise<"created" | "updated"> {
  const body = `${COMMENT_MARKER}\n${receipt}`;
  const existing = (await api.list()).find((c) => (c.body ?? "").includes(COMMENT_MARKER));
  if (existing) {
    await api.update(existing.id, body);
    return "updated";
  }
  await api.create(body);
  return "created";
}

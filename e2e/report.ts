// Renders the audit result as the markdown table used by the README and the notes.
import type { HarmlessRow, MutationRow } from "./mutation-audit.js";

interface AuditOut {
  ranAt: string;
  node: string;
  selector: string | null;
  testFiles: number;
  rows: MutationRow[];
  harmless: HarmlessRow[];
}

export function renderMarkdown(r: AuditOut): string {
  const misses = r.rows.reduce((n, x) => n + (x.misses?.length ?? 0), 0);
  const caught = r.rows.reduce((n, x) => n + x.failingTests, 0);
  const broke = r.rows.filter((x) => x.failingTests > 0).length;
  const withSel = r.harmless.filter((h) => h.reusedFiles !== null);
  const share = withSel.length
    ? withSel.reduce((s, h) => s + (h.reusedFiles ?? 0) / h.totalFiles, 0) / withSel.length
    : null;
  const lines = [
    "# Mutation audit",
    "",
    `Ran ${r.ranAt} on Node ${r.node}. Orange: ${r.testFiles} test files.`,
    `Selection: ${r.selector ?? "not available (core select missing); full runs only, misses not measured"}.`,
    "",
    "| Measure | Result |",
    "| --- | --- |",
    `| Breaking mutations | ${r.rows.length} (${broke} made at least one test fail) |`,
    `| Failing tests caught (sum over mutations) | ${caught} |`,
    `| Misses (failing test in a file selection would reuse) | ${r.selector ? misses : "not measured"} |`,
    `| Harmless changes | ${r.harmless.length} (failing tests: ${r.harmless.reduce((n, h) => n + h.failingTests, 0)}) |`,
    `| Average share of test files reused on harmless changes | ${share === null ? "not measured" : `${(share * 100).toFixed(1)}%`} |`,
    "",
    "## Mutations",
    "",
    "| id | category | file | failing tests | failing files | reused files | misses |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...r.rows.map(
      (x) =>
        `| ${x.id} | ${x.category} | ${x.file} | ${x.failingTests} | ${x.failingFiles} | ${x.reusedFiles ?? "-"} | ${x.misses === null ? "-" : x.misses.length}${x.error ? ` (error: ${x.error})` : ""} |`,
    ),
    "",
    "## Harmless changes",
    "",
    "| id | file | failing tests | reused files |",
    "| --- | --- | --- | --- |",
    ...r.harmless.map(
      (h) =>
        `| ${h.id} | ${h.file} | ${h.failingTests} | ${h.reusedFiles ?? "-"} / ${h.totalFiles} |`,
    ),
    "",
  ];
  const missRows = r.rows.flatMap((x) =>
    (x.misses ?? []).map((m) => `- ${x.id} (${x.file}): ${m.file} › ${m.test}`),
  );
  if (missRows.length) lines.push("## Misses", "", ...missRows, "");
  return lines.join("\n");
}

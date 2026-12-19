// Runs the mutation audit and writes e2e/results/mutation-audit.{json,md}.
// AUDIT_ONLY=id1,id2 limits the run to some mutations or harmless changes.
import * as fs from "node:fs";
import * as path from "node:path";
import { expect, test } from "vitest";
import { resultsDir, runAudit } from "./mutation-audit.js";
import { renderMarkdown } from "./report.js";

test("mutation audit: every mutation breaks a test, 0 misses", async () => {
  const only = process.env.AUDIT_ONLY?.split(",").filter(Boolean);
  const result = await runAudit(only ? { only } : {});
  const out = { ranAt: new Date().toISOString(), node: process.versions.node, ...result };
  fs.mkdirSync(resultsDir, { recursive: true });
  const suffix = only ? ".partial" : "";
  fs.writeFileSync(
    path.join(resultsDir, `mutation-audit${suffix}.json`),
    `${JSON.stringify(out, null, 2)}\n`,
  );
  fs.writeFileSync(path.join(resultsDir, `mutation-audit${suffix}.md`), renderMarkdown(out));
  // Every breaking mutation must break something, harmless ones must break nothing.
  expect(result.rows.filter((r) => r.error || r.failingTests === 0).map((r) => r.id)).toEqual([]);
  expect(result.harmless.filter((h) => h.failingTests > 0).map((h) => h.id)).toEqual([]);
  // The invariant. Never weaken this line.
  expect(
    result.rows.flatMap((r) => (r.misses ?? []).map((m) => `${r.id}: ${m.file} › ${m.test}`)),
  ).toEqual([]);
});

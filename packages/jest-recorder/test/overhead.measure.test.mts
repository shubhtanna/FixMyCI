import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "vitest";
import { plainRun, recordFixture, repoRoot } from "./harness.mjs";

// Measures recorder overhead on the full Orange suite (about 6 minutes). Run with
// `npm run measure:overhead`; results go to .ci-once/overhead.json and into PROGRESS.md.
it("records Orange with overhead under 3x", () => {
  const dir = path.join(repoRoot, "demo", "orange");
  const plainMs = plainRun(dir);
  const { records, ms } = recordFixture(dir);
  const rel = (p: string) => path.relative(dir, p);
  const summary = records.map((r) => ({
    test: rel(r.testPath),
    reads: r.reads.map(rel),
    envKeys: r.envKeys,
    listedDirs: r.listedDirs.map(rel),
    taints: r.taints.map((t) => `${t.kind}:${t.detail}`),
  }));
  const result = {
    plainMs,
    recordMs: ms,
    ratio: +(ms / plainMs).toFixed(3),
    files: records.length,
  };
  fs.mkdirSync(path.join(repoRoot, ".ci-once"), { recursive: true });
  fs.writeFileSync(
    path.join(repoRoot, ".ci-once", "overhead.json"),
    JSON.stringify({ result, summary }, null, 1),
  );
  console.log(JSON.stringify(result));
  expect(records).toHaveLength(60);
  expect(result.ratio).toBeLessThan(3);
}, 900_000);

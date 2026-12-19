// Runs the Phase 9 real-world replay and writes e2e/results/realworld-replay.{json,md}.
// REPLAY_ROOT (clone path), REPLAY_BRANCH (default origin/HEAD's branch), REPLAY_COUNT (30).
import * as fs from "node:fs";
import * as path from "node:path";
import { expect, test } from "vitest";
import { resultsDir } from "./mutation-audit.js";
import { runReplay, writeReplayResults } from "./realworld-replay.js";

test("real-world replay: 0 misses", async () => {
  const root = process.env.REPLAY_ROOT ?? "/home/user/realworld/class-validator";
  const progress = path.join(resultsDir, "realworld-replay.progress.log");
  fs.mkdirSync(resultsDir, { recursive: true });
  fs.writeFileSync(progress, "");
  const log = (s: string) => {
    console.log(s);
    fs.appendFileSync(progress, `${new Date().toISOString()} ${s}\n`);
  };
  const result = await runReplay({
    root,
    branch: process.env.REPLAY_BRANCH ?? "develop",
    count: Number(process.env.REPLAY_COUNT ?? 30),
    repoName: process.env.REPLAY_REPO ?? "typestack/class-validator",
    log,
  });
  const { misses } = writeReplayResults(result);
  // The invariant. Never weaken this line.
  expect(misses).toBe(0);
});

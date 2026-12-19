// Phase 9: real-world replay. Walks the last N first-parent commits of a local clone and, for
// each commit, runs the bundled Action twice, the way a team's CI would:
//   1. pull_request, mode enforce: what CI ONCE would really run and reuse (measured time).
//   2. push, mode shadow: the full suite. It checks step 1 (a wrong green is a miss), counts
//      escapes and records the baseline the next commit is compared with.
// Dependencies are reinstalled (npm ci --ignore-scripts) whenever the lockfile changes.
//
//   node e2e/replay.mjs <clone-dir> [--commits 30] [--name label]
//
// Writes e2e/results/replay-<name>.json and .md. The clone's work tree is checked out and
// cleaned on every step: use a throwaway clone.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { runAction } from "./local-action.mjs";

const args = process.argv.slice(2);
const clone = path.resolve(args[0] ?? "");
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const count = Number(opt("commits", "30"));
const name = opt("name", path.basename(clone));
const git = (...a) => execFileSync("git", a, { cwd: clone, encoding: "utf8" }).trim();

const head = git("rev-parse", "HEAD");
// --from <sha>: replay from that commit (for example where the project adopted Jest) to HEAD.
const from = opt("from", null);
const commits = git(
  "rev-list",
  "--first-parent",
  ...(from ? [`${from}^..${head}`] : ["-n", String(count + 1), head]),
)
  .split("\n")
  .reverse();
const work = mkdtempSync(path.join(os.tmpdir(), `ci-once-replay-${name}-`));
const cache = path.join(work, "cache");
const rows = [];
let lastLock = null;

function checkout(sha) {
  git("checkout", "-q", "--force", sha);
  git("clean", "-fdq", "-e", "node_modules");
  const lock = git("rev-parse", `${sha}:package-lock.json`);
  if (lock !== lastLock) {
    try {
      execFileSync("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund", "--silent"], {
        cwd: clone,
        stdio: "inherit",
      });
    } catch {
      lastLock = null;
      return false; // this commit's lockfile does not install with today's npm: skipped
    }
    lastLock = lock;
  }
  return true;
}

for (const [i, sha] of commits.entries()) {
  if (!checkout(sha)) {
    console.log(JSON.stringify({ i, sha: sha.slice(0, 7), skipped: "npm ci failed" }));
    rows.push({ i, sha: sha.slice(0, 7), skipped: "npm ci failed" });
    continue;
  }
  const subject = git("log", "-1", "--format=%s", sha);
  const changed =
    i === 0
      ? null
      : git("diff", "--name-only", commits[i - 1], sha)
          .split("\n")
          .filter(Boolean).length;
  let pr = null;
  if (i > 0) {
    pr = runAction(clone, {
      event: "pull_request",
      mode: "enforce",
      cache,
      sha,
      out: path.join(work, `${i}-pr`),
    });
    rmSync(path.join(clone, ".ci-once"), { recursive: true, force: true });
  }
  const push = runAction(clone, {
    event: "push",
    mode: "shadow",
    cache,
    sha,
    message: subject,
    out: path.join(work, `${i}-push`),
  });
  const o = push.outputs;
  const row = {
    i,
    sha: sha.slice(0, 7),
    subject: subject.slice(0, 60),
    changedFiles: changed,
    full: {
      status: push.status,
      passed: push.status === 0,
      seconds: push.seconds,
      files: Number(o["test-files-run"]),
      wouldReuse: push.wouldReuse,
      escapes: Number(o.escapes),
      fellBack: o["fell-back"] === "true",
      reason: o.reason,
    },
    enforce: pr && {
      status: pr.status,
      passed: pr.status === 0,
      seconds: pr.seconds,
      run: Number(pr.outputs["test-files-run"]),
      reused: Number(pr.outputs["test-files-reused"]),
      fellBack: pr.outputs["fell-back"] === "true",
      reason: pr.outputs.reason,
    },
  };
  // A miss: enforce said green but the full suite at the same commit failed.
  row.miss = Boolean(row.enforce && row.enforce.passed && !row.full.passed);
  rows.push(row);
  console.log(JSON.stringify(row));
}
git("checkout", "-q", "--force", head);

const replayed = rows.filter((r) => r.enforce);
const skipped = rows.filter((r) => r.skipped).length;
const sum = (f) => replayed.reduce((n, r) => n + f(r), 0);
const totalFiles = sum((r) => r.enforce.run + r.enforce.reused);
const summary = {
  project: name,
  commits: replayed.length,
  skipped,
  misses: rows.filter((r) => r.miss).length,
  escapes: sum((r) => r.full.escapes),
  fellBack: replayed.filter((r) => r.enforce.fellBack || r.full.fellBack).length,
  reusedShare: totalFiles ? sum((r) => r.enforce.reused) / totalFiles : 0,
  enforceSeconds: Math.round(sum((r) => r.enforce.seconds) * 10) / 10,
  fullSeconds: Math.round(sum((r) => r.full.seconds) * 10) / 10,
  node: process.version,
  date: new Date().toISOString(),
};
console.log(JSON.stringify(summary));

const results = path.resolve(import.meta.dirname, "results");
mkdirSync(results, { recursive: true });
writeFileSync(
  path.join(results, `replay-${name}.json`),
  `${JSON.stringify({ summary, rows }, null, 2)}\n`,
);
const md = [
  `# Real-world replay: ${name}`,
  "",
  `${summary.commits} commits, replayed locally on ${summary.date.slice(0, 10)} (Node ${summary.node}). Enforce = a pull request run against the previous commit's baseline; full = the shadow push run at the same commit.`,
  "",
  `**Misses: ${summary.misses}** · escapes: ${summary.escapes} · fell back: ${summary.fellBack} · test files reused: ${(summary.reusedShare * 100).toFixed(1)}% · enforce ${summary.enforceSeconds} s vs full ${summary.fullSeconds} s (wall-clock of the whole CI ONCE step, this machine)`,
  "",
  "| # | Commit | Files changed | Enforce: run / reused | Enforce s | Full s | Escapes | Why |",
  "| - | ------ | ------------- | --------------------- | --------- | ------ | ------- | --- |",
  ...replayed.map(
    (r) =>
      `| ${r.i} | \`${r.sha}\` ${r.subject.replace(/\|/g, "/")} | ${r.changedFiles} | ${r.enforce.run} / ${r.enforce.reused} | ${r.enforce.seconds} | ${r.full.seconds} | ${r.full.escapes} | ${(r.enforce.reason ?? "").replace(/\|/g, "/").slice(0, 80)} |`,
  ),
  "",
];
writeFileSync(path.join(results, `replay-${name}.md`), md.join("\n"));

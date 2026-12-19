// Phase 9: real-world replay. Replays the last N merged commits (first-parent) of a real
// open-source Jest project through the runner's own runOnce, exactly as the Action would run
// on each push to the default branch in shadow mode: a trusted, recorded full run that also
// computes what selection would have done against the parent's baseline, counts escapes and
// (when green) saves the new baseline. Shadow and trusted are the same run here (the runner
// allows mode "shadow" with trusted=true), so each commit costs one Jest run, not two.
//
// A MISS is a failing test in a file selection would have reused. It must be 0; it is
// reported, never hidden.
//
// Run: REPLAY_ROOT=/home/user/realworld/class-validator npx vitest run -c e2e/vitest.realworld.config.ts

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { JestFileResult } from "../packages/core/src/contract.js";
import { failingTests, parseJestJson, resultsDir } from "./mutation-audit.js";

export interface CommitRow {
  index: number;
  sha: string;
  subject: string;
  changedFiles: string[];
  reinstalled: boolean;
  skipped?: string;
  baselineCommit: string | null;
  filesTotal: number;
  wouldRun: number;
  wouldReuse: number;
  fullRunReason: string | null;
  topReason: string;
  runReasons: Record<string, number>;
  failing: { file: string; test: string }[];
  misses: { file: string; test: string }[];
  runnerEscapes: number;
  fellBack: boolean;
  passed: boolean;
  baselineSaved: boolean;
  fullRunWallMs: number;
  /** Sum of baseline per-file durations of the files selection would have run (estimate). */
  wouldRunBaselineMs: number;
  /** Sum of baseline per-file durations of every file (serial estimate). */
  allFilesBaselineMs: number;
}

const git = (root: string, ...args: string[]) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

function install(root: string): void {
  execFileSync("npm", ["ci", "--no-audit", "--no-fund", "--ignore-scripts"], {
    cwd: root,
    stdio: "pipe",
  });
}

export async function runReplay(opts: {
  root: string;
  branch: string;
  count: number;
  repoName: string;
  log: (s: string) => void;
}) {
  const { root, log } = opts;
  const runner: any = await import("../packages/runner/src/index.js");
  const core: any = await import("../packages/core/src/index.js");
  const storeDir = fs.mkdtempSync(path.join(os.tmpdir(), "ci-once-replay-store-"));
  const store = new runner.LocalFolderStore(storeDir);
  const jestMajor = JSON.parse(
    fs.readFileSync(path.join(root, "node_modules", "jest", "package.json"), "utf8"),
  ).version.split(".")[0];
  const env = {
    os: process.platform,
    arch: process.arch,
    node: process.versions.node.split(".").slice(0, 2).join("."),
    jest: jestMajor,
    runnerImage: null,
    matrix: {},
  };
  const envKey: string = core.core.computeEnvKey(env, 1);
  const processEnv: Record<string, string | undefined> = { ...process.env, CI: "true" };

  const shas = git(root, "rev-list", "--first-parent", `--max-count=${opts.count + 1}`, opts.branch)
    .split("\n")
    .reverse();
  const [baseSha, ...replay] = shas;
  if (!baseSha) throw new Error("no commits");

  const runCommit = async (sha: string, mode: "full" | "shadow") => {
    const workDir = path.join(root, ".ci-once");
    fs.rmSync(workDir, { recursive: true, force: true });
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "ci-once-replay-out-"));
    const passes: JestFileResult[][] = [];
    const exec = async (cmd: string, args: string[], o: any) => {
      const res = await runner.spawnExec(cmd, args, o);
      const out = args.find((a) => a.startsWith("--outputFile="))?.slice("--outputFile=".length);
      if (out && fs.existsSync(out))
        passes.push(parseJestJson(root, JSON.parse(fs.readFileSync(out, "utf8"))));
      return res;
    };
    const clock = () => performance.now();
    const jestBin = `${process.execPath} ${path.join(root, "node_modules", "jest", "bin", "jest.js")} --maxWorkers=4`;
    const before = await store.load(envKey);
    const prevBaseline: any = before ? core.core.parseBaseline(before.baseline) : null;
    const t0 = clock();
    const result = await runner.runOnce(
      {
        root,
        mode,
        // The project's own script is `jest --coverage --verbose`, which CI ONCE cannot
        // preserve; a user would set `test-command: npx jest` (see the notes).
        testCommand: "npx jest",
        jestBin,
        trusted: true,
        forceFull: false,
        extraGlobalPatterns: [],
        repoName: opts.repoName,
        commit: sha,
        sampleRate: 0,
        outDir,
      },
      {
        core: core.core,
        store,
        exec,
        jest: () => runner.createJestDriver({ root, workDir, jestBin, processEnv, exec, clock }),
        repo: runner.createRepoView(root),
        env,
        processEnv,
        now: () => new Date(),
        clock,
        log: (m: string) => {
          if (process.env.REPLAY_DEBUG) log(`[runOnce] ${m}`);
        },
      },
    );
    const wallMs = clock() - t0;
    const proof = JSON.parse(fs.readFileSync(path.join(outDir, "proof.json"), "utf8"));
    fs.rmSync(outDir, { recursive: true, force: true });
    const after = await store.load(envKey);
    const failing = new Map<string, { file: string; test: string }>();
    for (const pass of passes)
      for (const f of failingTests(pass)) failing.set(`${f.file}\0${f.test}`, f);
    return {
      report: result.report,
      proof,
      prevBaseline,
      failing: [...failing.values()],
      allFiles: passes[0]?.map((r) => r.file) ?? [],
      wallMs,
      saved: after !== null && JSON.stringify(after.baseline) !== JSON.stringify(before?.baseline),
    };
  };

  // Baseline commit: install, trusted full recorded run.
  git(root, "checkout", "-q", "--detach", baseSha);
  install(root);
  let installedSha = baseSha;
  const base = await runCommit(baseSha, "full");
  log(
    `baseline ${baseSha.slice(0, 7)}: files=${base.allFiles.length} failing=${base.failing.length} saved=${base.saved} fellBack=${base.report.fellBack} wall=${Math.round(base.wallMs)}ms`,
  );
  if (base.report.fellBack || !base.saved)
    throw new Error(`baseline run did not save: ${base.report.reason}`);

  const rows: CommitRow[] = [];
  let i = 0;
  for (const sha of replay) {
    i++;
    const subject = git(root, "log", "-1", "--format=%s", sha);
    const parent = git(root, "rev-parse", `${sha}^1`);
    const changedFiles = git(root, "diff", "--name-only", parent, sha).split("\n").filter(Boolean);
    git(root, "checkout", "-q", "--detach", sha);
    const lockChanged =
      git(root, "diff", "--name-only", installedSha, sha, "--", "package-lock.json", "package.json")
        .length > 0;
    const row: Partial<CommitRow> = {
      index: i,
      sha,
      subject,
      changedFiles,
      reinstalled: false,
    };
    try {
      if (lockChanged) {
        install(root);
        installedSha = sha;
        row.reinstalled = true;
      }
    } catch (e) {
      row.skipped = `install failed: ${(e as Error).message.split("\n")[0]}`;
      log(`#${i} ${sha.slice(0, 7)} SKIPPED ${row.skipped}`);
      rows.push(row as CommitRow);
      continue;
    }
    const o = await runCommit(sha, "shadow");
    const wouldReuse = new Set<string>(o.proof.wouldReuse.map((r: { path: string }) => r.path));
    const runReasons: Record<string, number> = {};
    for (const r of o.proof.run as { path: string; reason: string }[]) {
      const k = r.reason.split(":")[0] ?? r.reason;
      runReasons[k] = (runReasons[k] ?? 0) + 1;
    }
    const durs = (f: string) => o.prevBaseline?.testFiles?.[f]?.durationMs ?? 0;
    const total = o.allFiles.length;
    const wouldRunFiles = o.allFiles.filter((f) => !wouldReuse.has(f));
    Object.assign(row, {
      baselineCommit: o.proof.baselineCommit,
      filesTotal: total,
      wouldRun: wouldRunFiles.length,
      wouldReuse: wouldReuse.size,
      fullRunReason: o.proof.fullRunReason,
      topReason: o.report.reason,
      runReasons,
      failing: o.failing,
      misses: o.failing.filter((f) => wouldReuse.has(f.file)),
      runnerEscapes: o.report.escapes,
      fellBack: o.report.fellBack,
      passed: o.report.passed,
      baselineSaved: o.saved,
      fullRunWallMs: Math.round(o.wallMs),
      wouldRunBaselineMs: wouldRunFiles.reduce((n, f) => n + durs(f), 0),
      allFilesBaselineMs: o.allFiles.reduce((n, f) => n + durs(f), 0),
    });
    const r = row as CommitRow;
    log(
      `#${i} ${sha.slice(0, 7)} ${subject.slice(0, 50)} | run=${r.wouldRun}/${total} reuse=${r.wouldReuse} failing=${r.failing.length} misses=${r.misses.length} escapes=${r.runnerEscapes} fellBack=${r.fellBack} saved=${r.baselineSaved} wall=${r.fullRunWallMs}ms reason=${r.topReason}`,
    );
    rows.push(r);
  }
  git(root, "checkout", "-q", opts.branch);
  fs.rmSync(storeDir, { recursive: true, force: true });
  return {
    repo: opts.repoName,
    root,
    branch: opts.branch,
    envKey,
    jestMajor,
    baseline: {
      sha: baseSha,
      files: base.allFiles.length,
      failing: base.failing.length,
      wallMs: Math.round(base.wallMs),
    },
    rows,
  };
}

export type ReplayResult = Awaited<ReturnType<typeof runReplay>>;

export function renderReplayMarkdown(r: ReplayResult & { ranAt: string; node: string }): string {
  const done = r.rows.filter((x) => !x.skipped);
  const misses = done.reduce((n, x) => n + x.misses.length, 0);
  const avgShare = done.length
    ? done.reduce((n, x) => n + (x.filesTotal ? x.wouldReuse / x.filesTotal : 0), 0) / done.length
    : 0;
  const fullMs = done.reduce((n, x) => n + x.fullRunWallMs, 0);
  // Enforce estimate: each commit's measured full-run wall-clock scaled by the share of
  // baseline file-time that selection would have run. An estimate: it ignores Jest start-up
  // cost (which a selective run still pays) and parallelism effects.
  const estMs = done.reduce(
    (n, x) =>
      n +
      (x.allFilesBaselineMs > 0
        ? x.fullRunWallMs * (x.wouldRunBaselineMs / x.allFilesBaselineMs)
        : x.fullRunWallMs),
    0,
  );
  const fellBack = done.filter((x) => x.fellBack);
  const fullReasons = new Map<string, number>();
  for (const x of done)
    if (x.fullRunReason)
      fullReasons.set(x.fullRunReason, (fullReasons.get(x.fullRunReason) ?? 0) + 1);
  const s = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
  const lines = [
    `# Real-world replay: ${r.repo}`,
    "",
    `Ran at ${r.ranAt} on Node ${r.node}, Jest ${r.jestMajor}, local machine with 4 shared cores (timings are indicative).`,
    `Baseline commit ${r.baseline.sha.slice(0, 7)}: ${r.baseline.files} test files, ${r.baseline.failing} failing, trusted full run ${s(r.baseline.wallMs)}.`,
    "Each later commit: one runOnce with mode shadow and trusted=true (what a push to the default branch does): a recorded full run, the selection against the parent's baseline, escapes counted, and a new baseline saved when green.",
    "",
    "## Summary",
    "",
    `- Commits replayed: ${done.length} of ${r.rows.length} (skipped: ${r.rows.length - done.length})`,
    `- **Misses: ${misses}** (a failing test in a file selection would have reused; must be 0)`,
    `- Runner escapes: ${done.reduce((n, x) => n + x.runnerEscapes, 0)}`,
    `- Average share of test files enforce mode would reuse: ${(avgShare * 100).toFixed(1)}%`,
    `- Commits where selection ran everything (full-run reason): ${done.filter((x) => x.fullRunReason).length}`,
    ...[...fullReasons].map(([k, v]) => `  - ${v} × ${k}`),
    `- Total full-run wall-clock (measured, recorded runs): ${s(fullMs)}`,
    `- Estimated enforce-mode time (estimate: full-run wall-clock × share of baseline file-time selection would run): ${s(estMs)}`,
    `- Fallbacks: ${fellBack.length}${fellBack.map((x) => ` (${x.sha.slice(0, 7)}: ${x.topReason})`).join("")}`,
    `- Commits with failing tests in the full run: ${done.filter((x) => x.failing.length > 0).length}`,
    "",
    "## Per commit",
    "",
    "| # | commit | subject | changed | reinstall | run / reuse / total | failing | misses | fell back | full run | est. selected time | reason |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const x of r.rows) {
    if (x.skipped) {
      lines.push(
        `| ${x.index} | ${x.sha.slice(0, 7)} | ${x.subject} | | | skipped: ${x.skipped} | | | | | | |`,
      );
      continue;
    }
    const est =
      x.allFilesBaselineMs > 0
        ? x.fullRunWallMs * (x.wouldRunBaselineMs / x.allFilesBaselineMs)
        : x.fullRunWallMs;
    lines.push(
      `| ${x.index} | ${x.sha.slice(0, 7)} | ${x.subject.replace(/\|/g, "/")} | ${x.changedFiles.length} | ${x.reinstalled ? "yes" : "no"} | ${x.wouldRun} / ${x.wouldReuse} / ${x.filesTotal} | ${x.failing.length} | ${x.misses.length} | ${x.fellBack ? "yes" : "no"} | ${s(x.fullRunWallMs)} | ${s(est)} (est.) | ${(
        x.fullRunReason ??
          (Object.entries(x.runReasons)
            .map(([k, v]) => `${v} × ${k}`)
            .join("; ") ||
            "all reused")
      ).replace(/\|/g, "/")} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

export function writeReplayResults(r: ReplayResult): { misses: number } {
  const out = { ranAt: new Date().toISOString(), node: process.versions.node, ...r };
  fs.mkdirSync(resultsDir, { recursive: true });
  fs.writeFileSync(
    path.join(resultsDir, "realworld-replay.json"),
    `${JSON.stringify(out, null, 2)}\n`,
  );
  fs.writeFileSync(path.join(resultsDir, "realworld-replay.md"), renderReplayMarkdown(out));
  return { misses: r.rows.reduce((n, x) => n + (x.misses?.length ?? 0), 0) };
}

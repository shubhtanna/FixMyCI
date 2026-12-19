// runOnce: one CI ONCE step from envKey to receipt. Every path that is not certain ends in a
// full run; any exception runs the user's own test command (PLAN §6.10).
import * as fs from "node:fs";
import * as path from "node:path";
import {
  type Baseline,
  type CoreApi,
  type EnvInfo,
  type Mode,
  type RepoView,
  type RunReport,
  SCHEMA_VERSION,
} from "../../core/src/contract.js";
import {
  createRepoView,
  detectUnsupported,
  type JestCommand,
  parseTestCommand,
} from "../../core/src/index.js";
import { type Ctx, decide, fallback, loadBaseline, type Outcome, UNREADABLE } from "./decide.js";
import { commandEnv, createJestDriver, type JestDriver, realRoot } from "./driver.js";
import type { ExecFn } from "./exec.js";
import { UnsupportedConfigError } from "./jest-config.js";
import { ageOf, LINUX_RATE_USD_PER_MIN, renderReceipt, shouldSuggestEnforce } from "./receipt.js";
import { buildProof, buildReport, parallelFactor } from "./report.js";
import type { BaselineStore } from "./store.js";

export interface RunOptions {
  root: string;
  mode: Mode;
  testCommand: string;
  jestBin: string;
  /** A push to the default branch: always a full recorded run; the only run that saves. */
  trusted: boolean;
  /** The ci-once:full label or [ci full] in the commit message. */
  forceFull: boolean;
  extraGlobalPatterns: string[];
  repoName: string;
  commit: string;
  /** Fraction of reusable files re-run as a check in enforce mode (A4). Default 0.05. */
  sampleRate?: number;
  outDir: string; // receipt.md, report.json, proof.json go here
  /** USD per minute; null if unknown for this runner. Default: standard Linux x64. */
  ratePerMinute?: number | null;
}

export interface RunDeps {
  core: CoreApi;
  store: BaselineStore;
  exec: ExecFn;
  /** Defaults to the real driver (generated configs + spawned Jest). */
  jest?: JestDriver | ((command: JestCommand) => Promise<JestDriver>);
  /** Defaults to core's createRepoView over opts.root. */
  repo?: RepoView;
  env: EnvInfo;
  processEnv: Record<string, string | undefined>;
  now: () => Date;
  /** Monotonic ms; defaults to performance.now(). */
  clock?: () => number;
  log: ((msg: string) => void) | { info: (msg: string) => void };
}

export interface RunResult {
  report: RunReport;
  receipt: string; // markdown for the job summary / PR comment
}

/** Runs one CI ONCE step. Writes receipt.md, report.json and proof.json into opts.outDir. */
export async function runOnce(given: RunOptions, rawDeps: RunDeps): Promise<RunResult> {
  let opts: RunOptions = { ...given, root: realRoot(given.root) };
  const clock = rawDeps.clock ?? (() => performance.now());
  const rawLog = rawDeps.log;
  const log = typeof rawLog === "function" ? rawLog : (m: string) => rawLog.info(m);
  let deps: Ctx = {
    ...rawDeps,
    clock,
    log,
    repo: rawDeps.repo ?? createRepoView(opts.root),
    rawProcessEnv: rawDeps.processEnv,
  };
  const started = clock();
  const rate = opts.ratePerMinute === undefined ? LINUX_RATE_USD_PER_MIN : opts.ratePerMinute;
  let baseline: Baseline | null = null;
  let testFiles: string[] = [];
  let coverage = false;
  let out: Outcome;
  try {
    const pkg = readJson(path.join(opts.root, "package.json"));
    const parsed = parseTestCommand(opts.testCommand, scriptsOf(pkg));
    if (!parsed.ok) throw new UnsupportedConfigError(parsed.reason);
    const command = parsed.command;
    // Selection and recording compare env values as the tests see them, including the
    // command's own assignments (`TZ=UTC jest`). The driver applies them itself, so it gets
    // the raw env.
    deps = { ...deps, processEnv: commandEnv(rawDeps.processEnv, command) };
    // The command's flags and env are part of the environment: results recorded with one flag
    // set are never reused under another.
    const envKey = deps.core.computeEnvKey(
      { ...deps.env, jestCommand: command.signature },
      SCHEMA_VERSION,
    );
    const note = await loadBaseline(opts, deps, envKey).then((r) => {
      baseline = r.baseline;
      return r.note;
    });
    const jest =
      typeof rawDeps.jest === "function"
        ? await rawDeps.jest(command)
        : (rawDeps.jest ??
          (await createJestDriver({
            root: opts.root,
            workDir: path.join(opts.root, ".ci-once"),
            jestBin: opts.jestBin,
            processEnv: rawDeps.processEnv,
            exec: deps.exec,
            clock,
            command,
          })));
    if (!rawDeps.repo)
      deps = { ...deps, repo: createRepoView(opts.root, { jestConfig: jest.config }) };
    // A config file under any name is a global input (the default patterns only know
    // jest.config.*).
    const configRel = jest.configFile ? path.relative(opts.root, jest.configFile) : "";
    if (configRel && !configRel.startsWith("..") && !path.isAbsolute(configRel))
      opts = { ...opts, extraGlobalPatterns: [...opts.extraGlobalPatterns, toPosix(configRel)] };
    const unsupported = detectUnsupported({
      packageJson: pkg,
      jestConfig: jest.config,
      pnpmWorkspace: fs.existsSync(path.join(opts.root, "pnpm-workspace.yaml")),
      coverage: command.coverage,
    });
    if (unsupported) throw new UnsupportedConfigError(unsupported);
    coverage = command.coverage || jest.config?.collectCoverage === true;
    testFiles = await jest.listTests();
    out = await decide(opts, deps, jest, envKey, baseline, testFiles, note);
    if (note === UNREADABLE) {
      // PLAN §6.10: a corrupt baseline or unknown schema is a fall-back (everything ran, and
      // the receipt says why). A missing baseline on a first run is a normal full run.
      out = {
        ...out,
        fellBack: true,
        reason: out.reason.includes(UNREADABLE) ? out.reason : `${UNREADABLE}; ${out.reason}`,
      };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const reason =
      err instanceof UnsupportedConfigError
        ? `unsupported setup: ${msg}`
        : `internal error: ${msg}`;
    deps.log(`CI ONCE: ${reason}; running the full test command`);
    out = await fallback(opts, deps, reason);
  }
  if (coverage && out.reused.length > 0)
    out.warnings.push(
      "Coverage covers only the test files that ran; reused files add none. Upload coverage from full runs (pushes to the default branch).",
    );
  const wallMs = deps.clock() - started;
  const b = baseline as Baseline | null;
  const report = buildReport({
    mode: opts.mode,
    fellBack: out.fellBack,
    reason: out.reason,
    testFiles,
    fresh: out.fresh,
    reused: out.reused,
    baseline: b,
    wallMs,
    escapes: out.escapes,
    sampled: out.sampled,
    selectionMs: out.sel?.selectionMs ?? 0,
    passed: out.passed,
    ratePerMinute: rate,
  });
  const wouldReuseFiles = out.reused.length === 0 ? (out.sel?.reuse.map((r) => r.file) ?? []) : [];
  const wouldReuseMs = wouldReuseFiles.reduce((n, f) => n + (b?.testFiles[f]?.durationMs ?? 0), 0);
  const receipt = renderReceipt({
    report,
    wouldReuse: wouldReuseFiles.length,
    baselineAge: b ? ageOf(b.createdAt, deps.now()) : null,
    ratePerMinute: rate,
    suggestEnforce:
      opts.mode === "shadow" &&
      !out.fellBack &&
      shouldSuggestEnforce(b?.shadow ?? null, deps.now(), out.escapes),
    enforceEstimateMs:
      wouldReuseFiles.length > 0
        ? Math.max(0, wallMs - wouldReuseMs * parallelFactor(wallMs, out.fresh))
        : null,
    flakyFiles: out.flaky,
    warnings: out.warnings,
  });
  fs.mkdirSync(opts.outDir, { recursive: true });
  fs.writeFileSync(path.join(opts.outDir, "receipt.md"), receipt);
  fs.writeFileSync(path.join(opts.outDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const proof = buildProof(opts.mode, opts.commit, b, out.sel, out.reused.length > 0);
  fs.writeFileSync(path.join(opts.outDir, "proof.json"), `${JSON.stringify(proof, null, 2)}\n`);
  return { report, receipt };
}

function scriptsOf(pkg: unknown): Record<string, unknown> | null {
  const scripts = (pkg as { scripts?: unknown } | null)?.scripts;
  return scripts && typeof scripts === "object" ? (scripts as Record<string, unknown>) : null;
}

function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

function readJson(file: string): unknown {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

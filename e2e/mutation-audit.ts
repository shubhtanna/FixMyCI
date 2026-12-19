// Phase 8: the mutation audit. For a temp copy of demo/orange it records one trusted
// baseline, then applies each breaking mutation alone and runs CI ONCE's shadow comparison:
// selection (what would have been reused) against a full Jest run (what actually fails).
// A MISS is a failing test inside a file selection would have reused. It must be 0. A miss
// is a recorder or selector bug: it is reported, never hidden.
//
// Run: npx vitest run -c e2e/vitest.audit.config.ts   (vitest resolves the packages' .js
// specifiers to .ts; plain `node` type stripping does not).
// Speed knobs (timing only, not which tests can fail): ORANGE_INTEGRITY_ROUNDS=20, 4 workers.

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  Baseline,
  FileRecord,
  JestFileResult,
  RepoView,
  Selection,
} from "../packages/core/src/contract.js";
import { HARMLESS, type HarmlessChange, MUTATIONS, type Mutation } from "./mutations.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, "..");
const orangeSrc = path.join(repoRoot, "demo", "orange");
const recorderBuild = path.join(repoRoot, "packages", "jest-recorder", "build");
export const resultsDir = path.join(here, "results");

export const AUDIT_ENV: Record<string, string | undefined> = {
  ...process.env,
  ORANGE_INTEGRITY_ROUNDS: "20",
  CART_MAX_ITEMS: undefined,
  ORANGE_NETWORK_TESTS: undefined,
};
delete AUDIT_ENV.CART_MAX_ITEMS;
delete AUDIT_ENV.ORANGE_NETWORK_TESTS;

// ------------------------------------------------------------------ work tree --------------

export function makeWorkTree(): string {
  // Real path: Jest and the recorder report real paths (macOS /var is a symlink to /private/var).
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ci-once-audit-")));
  fs.cpSync(orangeSrc, dir, {
    recursive: true,
    filter: (src) => !/[\\/](node_modules|\.ci-once)$/.test(src),
  });
  fs.symlinkSync(path.join(orangeSrc, "node_modules"), path.join(dir, "node_modules"), "dir");
  return dir;
}

interface Applied {
  revert(): void;
}

export function applyEdit(
  root: string,
  file: string,
  find: string | undefined,
  replace: string | undefined,
  create?: string,
): Applied {
  const abs = path.join(root, file);
  if (find === undefined) {
    if (fs.existsSync(abs)) throw new Error(`${file} already exists`);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, create ?? "");
    return { revert: () => fs.rmSync(abs) };
  }
  const before = fs.readFileSync(abs, "utf8");
  const count = before.split(find).length - 1;
  if (count !== 1) throw new Error(`${file}: find string occurs ${count} times, expected 1`);
  fs.writeFileSync(
    abs,
    before.replace(find, () => replace ?? ""),
  );
  return { revert: () => fs.writeFileSync(abs, before) };
}

// ------------------------------------------------------------------ Jest runs --------------

function jestBin(): string {
  return path.join(orangeSrc, "node_modules", "jest", "bin", "jest.js");
}

/** Parses Jest's --json output into the contract's per-file shape (repo-relative paths). */
export function parseJestJson(root: string, json: any): JestFileResult[] {
  return (json.testResults ?? []).map((r: any): JestFileResult => {
    const tests = (r.assertionResults ?? []).map((a: any) => ({
      name: [...(a.ancestorTitles ?? []), a.title].join(" › "),
      status: a.status === "passed" ? "passed" : a.status === "failed" ? "failed" : "skipped",
      durationMs: a.duration ?? 0,
    }));
    const failed = r.status === "failed" || tests.some((t: any) => t.status === "failed");
    const allSkipped = tests.length > 0 && tests.every((t: any) => t.status === "skipped");
    return {
      file: path.relative(root, r.name).split(path.sep).join("/"),
      status: failed ? "failed" : allSkipped ? "skipped" : "passed",
      durationMs: (r.endTime ?? 0) - (r.startTime ?? 0),
      tests,
      failureMessage: r.failureMessage || null,
    };
  });
}

/** A plain full run. Returns per-file results; a suite that fails to compile is "failed". */
export function fullRun(
  root: string,
  record = false,
): { results: JestFileResult[]; records: FileRecord[] } {
  const work = path.join(root, ".ci-once");
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const out = path.join(work, "jest.json");
  const args = [
    jestBin(),
    "--ci",
    "--maxWorkers=4",
    "--json",
    `--outputFile=${out}`,
    "--cacheDirectory",
    path.join(os.tmpdir(), "ci-once-audit-jest-cache"),
  ];
  const env: Record<string, string | undefined> = { ...AUDIT_ENV };
  if (record) {
    const config = path.join(work, "jest.record.config.cjs");
    fs.writeFileSync(
      config,
      `const base = require(${JSON.stringify(path.join(root, "jest.config.cjs"))});
module.exports = { ...base, rootDir: ${JSON.stringify(root)}, testEnvironment: ${JSON.stringify(path.join(recorderBuild, "environment.js"))} };\n`,
    );
    args.push("-c", config);
    Object.assign(env, {
      CI_ONCE_PROJECT_ROOT: root,
      CI_ONCE_RECORD_DIR: path.join(work, "records"),
      CI_ONCE_BASE_ENV: path.join(
        orangeSrc,
        "node_modules",
        "jest-environment-node",
        "build",
        "index.js",
      ),
      NODE_OPTIONS: `--require ${path.join(recorderBuild, "preload.js")}`,
    });
  }
  try {
    execFileSync(process.execPath, args, {
      cwd: root,
      stdio: "pipe",
      env: env as NodeJS.ProcessEnv,
    });
  } catch {
    // Failing tests exit non-zero; the JSON file holds the results.
  }
  if (!fs.existsSync(out)) throw new Error("jest wrote no JSON output");
  const results = parseJestJson(root, JSON.parse(fs.readFileSync(out, "utf8")));
  const recDir = path.join(work, "records");
  const records =
    record && fs.existsSync(recDir)
      ? fs
          .readdirSync(recDir)
          .map((f) => JSON.parse(fs.readFileSync(path.join(recDir, f), "utf8")) as FileRecord)
      : [];
  return { results, records };
}

export function failingTests(results: JestFileResult[]): { file: string; test: string }[] {
  const out: { file: string; test: string }[] = [];
  for (const r of results) {
    if (r.status !== "failed") continue;
    const failed = r.tests.filter((t) => t.status === "failed");
    // A suite that fails to load (type error, missing export) has no test entries.
    if (failed.length === 0) out.push({ file: r.file, test: "(suite failed to run)" });
    for (const t of failed) out.push({ file: r.file, test: t.name });
  }
  return out;
}

// ------------------------------------------------------------------ selection --------------

export interface Selector {
  kind: string;
  /** Builds the trusted baseline from a recorded full run of the clean tree. */
  baseline(root: string, results: JestFileResult[], records: FileRecord[]): Baseline;
  select(root: string, baseline: Baseline, testFiles: string[]): Selection;
}

/** Loads core's select + buildBaseline if they exist yet; null otherwise (verify-only audit). */
export async function loadSelector(): Promise<Selector | null> {
  const core: any = {};
  for (const mod of ["index", "select", "baseline", "repo", "env", "schema"]) {
    try {
      Object.assign(core, await import(`../packages/core/src/${mod}.js`));
    } catch {
      // Not built yet.
    }
  }
  if (
    typeof core.select !== "function" ||
    typeof core.buildBaseline !== "function" ||
    typeof core.createRepoView !== "function" ||
    typeof core.computeEnvKey !== "function"
  ) {
    return null;
  }
  const env = {
    os: process.platform,
    arch: process.arch,
    node: process.versions.node.split(".").slice(0, 2).join("."),
    jest: "30",
    runnerImage: null,
    matrix: {},
  };
  const envKey: string = core.computeEnvKey(env, 1);
  const view = (root: string): RepoView => core.createRepoView(root);
  return {
    kind: "core.select + core.buildBaseline (recorded baseline, shadow comparison in the audit)",
    baseline: (root, results, records) =>
      core.buildBaseline({
        previous: null,
        repo: view(root),
        repoName: "audit/orange",
        commit: "audit-baseline",
        env,
        envKey,
        records,
        results,
        flakyFiles: [],
        reused: [],
        processEnv: AUDIT_ENV,
        now: new Date(),
      }),
    select: (root, baseline, testFiles) =>
      core.select({
        baseline:
          typeof core.parseBaseline === "function"
            ? core.parseBaseline(JSON.parse(JSON.stringify(baseline)))
            : baseline,
        repo: view(root),
        testFiles,
        envKey,
        processEnv: AUDIT_ENV,
        extraGlobalPatterns: [],
        now: new Date(),
        sampleRate: 0,
        sampleSeed: "audit",
      }),
  };
}

// ------------------------------------------------------------------ runner tier ------------

/**
 * The preferred path: the runner's own runOnce with a LocalFolderStore, exactly as the Action
 * runs it. The baseline is a trusted `full` run; each mutation is an untrusted `shadow` run.
 * Exec is wrapped so every Jest --json pass (first run and retry) is read for failing tests.
 */
export async function loadRunner(): Promise<
  null | ((root: string, trusted: boolean) => Promise<ShadowOutcome>)
> {
  let runner: any;
  let core: any;
  try {
    runner = await import("../packages/runner/src/index.js");
    core = await import("../packages/core/src/index.js");
  } catch {
    return null;
  }
  if (typeof runner.runOnce !== "function" || !core.core) return null;
  const storeDir = fs.mkdtempSync(path.join(os.tmpdir(), "ci-once-audit-store-"));
  const store = new runner.LocalFolderStore(storeDir);
  const env = {
    os: process.platform,
    arch: process.arch,
    node: process.versions.node.split(".").slice(0, 2).join("."),
    jest: "30",
    runnerImage: null,
    matrix: {},
  };
  return async (root, trusted) => {
    const workDir = path.join(root, ".ci-once");
    fs.rmSync(workDir, { recursive: true, force: true });
    const passes: JestFileResult[][] = [];
    const exec = async (cmd: string, args: string[], o: any) => {
      const res = await runner.spawnExec(cmd, args, o);
      // CI ONCE's runs write results through its reporter (CI_ONCE_RESULTS_FILE), not --json.
      const outArg = args.find((a) => a.startsWith("--outputFile="));
      const out = o?.env?.CI_ONCE_RESULTS_FILE ?? outArg?.slice("--outputFile=".length);
      if (out && fs.existsSync(out))
        passes.push(parseJestJson(root, JSON.parse(fs.readFileSync(out, "utf8"))));
      return res;
    };
    const clock = () => performance.now();
    const jestBin = `${process.execPath} ${jestBin_()} --maxWorkers=4`;
    const outDir = path.join(root, ".ci-once-out");
    fs.mkdirSync(outDir, { recursive: true });
    const result = await runner.runOnce(
      {
        root,
        mode: trusted ? "full" : "shadow",
        testCommand: "npm test",
        jestBin,
        trusted,
        forceFull: false,
        extraGlobalPatterns: [],
        repoName: "audit/orange",
        commit: trusted ? "audit-baseline" : "audit-mutation",
        sampleRate: 0,
        outDir,
      },
      {
        core: core.core,
        store,
        exec,
        jest: () =>
          runner.createJestDriver({ root, workDir, jestBin, processEnv: AUDIT_ENV, exec, clock }),
        repo: runner.createRepoView(root),
        env,
        processEnv: AUDIT_ENV,
        now: () => new Date(),
        clock,
        log: (msg: string) => {
          if (process.env.AUDIT_DEBUG) console.log(`[runOnce] ${msg}`);
        },
      },
    );
    const proof = JSON.parse(fs.readFileSync(path.join(outDir, "proof.json"), "utf8"));
    fs.rmSync(outDir, { recursive: true, force: true });
    // A test counts as failing if it failed in any pass (first run or the single retry).
    const failing = new Map<string, { file: string; test: string }>();
    for (const pass of passes)
      for (const f of failingTests(pass)) failing.set(`${f.file}\0${f.test}`, f);
    return {
      report: result.report,
      wouldReuse: (proof.wouldReuse ?? []).map((r: { path: string }) => r.path),
      failing: [...failing.values()],
      allFiles: passes[0]?.map((r) => r.file) ?? [],
    };
  };
}

export interface ShadowOutcome {
  report: { escapes: number; fellBack: boolean; reason: string; passed: boolean };
  wouldReuse: string[];
  failing: { file: string; test: string }[];
  allFiles: string[];
}

function jestBin_(): string {
  return jestBin();
}

// ------------------------------------------------------------------ the audit --------------

export interface MutationRow {
  id: string;
  category: string;
  file: string;
  failingTests: number;
  failingFiles: number;
  reusedFiles: number | null;
  misses: { file: string; test: string }[] | null;
  runnerEscapes?: number;
  fellBack?: boolean;
  reason?: string;
  error?: string;
}

export interface HarmlessRow {
  id: string;
  file: string;
  failingTests: number;
  reusedFiles: number | null;
  totalFiles: number;
  reason?: string;
}

export async function runAudit(opts: { only?: string[]; log?: (s: string) => void } = {}) {
  // Progress also goes to a file, so a long or interrupted audit keeps what it measured.
  const progress = path.join(resultsDir, "mutation-audit.progress.log");
  fs.mkdirSync(resultsDir, { recursive: true });
  fs.writeFileSync(progress, "");
  const log =
    opts.log ??
    ((s: string) => {
      console.log(s);
      fs.appendFileSync(progress, `${new Date().toISOString()} ${s}\n`);
    });
  const root = makeWorkTree();
  log(`work tree: ${root}`);
  const pick = <T extends { id: string }>(list: T[]) =>
    opts.only ? list.filter((x) => opts.only?.includes(x.id)) : list;
  const shadow = await loadRunner();
  if (shadow) {
    log(
      "selection: runner runOnce (trusted full baseline, then shadow per mutation) + LocalFolderStore",
    );
    const base = await shadow(root, true);
    log(
      `baseline: fellBack=${base.report.fellBack} reason=${base.report.reason} files=${base.allFiles.length}`,
    );
    if (base.report.fellBack) throw new Error(`baseline run fell back: ${base.report.reason}`);
    if (!base.report.passed || base.failing.length)
      throw new Error(`baseline run not green: ${base.report.reason}`);
    const total = base.allFiles.length;
    const rows: MutationRow[] = [];
    for (const mu of pick(MUTATIONS)) {
      const row: MutationRow = {
        id: mu.id,
        category: mu.category,
        file: mu.file,
        failingTests: 0,
        failingFiles: 0,
        reusedFiles: null,
        misses: null,
      };
      let applied: Applied | undefined;
      try {
        applied = applyEdit(root, mu.file, mu.find, mu.replace);
        const o = await shadow(root, false);
        const reuse = new Set(o.wouldReuse);
        row.failingTests = o.failing.length;
        row.failingFiles = new Set(o.failing.map((f) => f.file)).size;
        row.reusedFiles = reuse.size;
        row.misses = o.failing.filter((f) => reuse.has(f.file));
        row.runnerEscapes = o.report.escapes;
        row.fellBack = o.report.fellBack;
        row.reason = o.report.reason;
      } catch (e) {
        row.error = (e as Error).message;
      } finally {
        applied?.revert();
      }
      log(
        `${mu.id}: failing=${row.failingTests} reused=${row.reusedFiles ?? "-"} misses=${row.misses?.length ?? "-"} escapes=${row.runnerEscapes ?? "-"}${row.error ? ` ERROR ${row.error}` : ""}`,
      );
      rows.push(row);
    }
    const harmless: HarmlessRow[] = [];
    for (const h of pick(HARMLESS)) {
      const applied = applyEdit(root, h.file, h.find, h.replace, h.create);
      try {
        const o = await shadow(root, false);
        harmless.push({
          id: h.id,
          file: h.file,
          failingTests: o.failing.length,
          reusedFiles: o.wouldReuse.length,
          totalFiles: total,
          reason: o.report.reason,
        });
        log(`${h.id}: failing=${o.failing.length} reused=${o.wouldReuse.length}/${total}`);
      } finally {
        applied.revert();
      }
    }
    fs.rmSync(root, { recursive: true, force: true });
    return {
      selector: "packages/runner runOnce (shadow mode) + LocalFolderStore",
      testFiles: total,
      rows,
      harmless,
    };
  }

  const selector = await loadSelector();
  log(
    selector
      ? `selection: ${selector.kind}`
      : "selection: core API not available yet; verifying mutations only",
  );
  const clean = fullRun(root, selector !== null);
  const cleanFailing = failingTests(clean.results);
  if (cleanFailing.length > 0)
    throw new Error(`clean tree is not green: ${JSON.stringify(cleanFailing)}`);
  const testFiles = clean.results.map((r) => r.file).sort();
  const baseline = selector ? selector.baseline(root, clean.results, clean.records) : null;
  log(`baseline: ${testFiles.length} test files, ${clean.records.length} records`);
  const rows: MutationRow[] = [];
  for (const mu of pick(MUTATIONS))
    rows.push(auditOne(root, mu, selector, baseline, testFiles, log));
  const harmless: HarmlessRow[] = [];
  for (const h of pick(HARMLESS))
    harmless.push(harmlessOne(root, h, selector, baseline, testFiles, log));
  fs.rmSync(root, { recursive: true, force: true });
  return { selector: selector?.kind ?? null, testFiles: testFiles.length, rows, harmless };
}

function reusedSet(sel: Selection | null): Set<string> | null {
  return sel ? new Set(sel.reuse.map((r) => r.file)) : null;
}

function auditOne(
  root: string,
  mu: Mutation,
  selector: Selector | null,
  baseline: Baseline | null,
  testFiles: string[],
  log: (s: string) => void,
): MutationRow {
  const row: MutationRow = {
    id: mu.id,
    category: mu.category,
    file: mu.file,
    failingTests: 0,
    failingFiles: 0,
    reusedFiles: null,
    misses: null,
  };
  let applied: Applied | undefined;
  try {
    applied = applyEdit(root, mu.file, mu.find, mu.replace);
    const reused =
      selector && baseline ? reusedSet(selector.select(root, baseline, testFiles)) : null;
    const failing = failingTests(fullRun(root).results);
    row.failingTests = failing.length;
    row.failingFiles = new Set(failing.map((f) => f.file)).size;
    if (reused) {
      row.reusedFiles = reused.size;
      row.misses = failing.filter((f) => reused.has(f.file));
    }
  } catch (e) {
    row.error = (e as Error).message;
  } finally {
    applied?.revert();
  }
  log(
    `${mu.id}: failing=${row.failingTests} reused=${row.reusedFiles ?? "-"} misses=${row.misses?.length ?? "-"}${row.error ? ` ERROR ${row.error}` : ""}`,
  );
  return row;
}

function harmlessOne(
  root: string,
  h: HarmlessChange,
  selector: Selector | null,
  baseline: Baseline | null,
  testFiles: string[],
  log: (s: string) => void,
): HarmlessRow {
  const applied = applyEdit(root, h.file, h.find, h.replace, h.create);
  try {
    const reused =
      selector && baseline ? reusedSet(selector.select(root, baseline, testFiles)) : null;
    const failing = failingTests(fullRun(root).results);
    const row = {
      id: h.id,
      file: h.file,
      failingTests: failing.length,
      reusedFiles: reused?.size ?? null,
      totalFiles: testFiles.length,
    };
    log(`${h.id}: failing=${row.failingTests} reused=${row.reusedFiles ?? "-"}/${row.totalFiles}`);
    return row;
  } finally {
    applied.revert();
  }
}

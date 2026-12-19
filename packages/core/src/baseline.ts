import { randomBytes } from "node:crypto";
import * as path from "node:path";
import {
  type Baseline,
  type BuildBaselineArgs,
  type FileRecord,
  type JestFileResult,
  type RepoView,
  SCHEMA_VERSION,
  type TestFileBaseline,
} from "./contract.js";
import { changedEnvKeys, recordEnv } from "./env.js";
import { fingerprint } from "./fingerprint.js";
import { isIgnoredPath } from "./hash.js";
import { type FileSystem, staticClosure } from "./imports.js";
import { scanNondeterminism } from "./nondeterminism.js";

/** Flaky files need this many consecutive clean passes on one fingerprint (PLAN 6.8). */
export const FLAKY_CLEAN_STREAK = 3;

/** Repo-relative "/" path, or null if outside the root or ignored. */
export function toRel(root: string, p: string): string | null {
  const rel = path.relative(root, path.resolve(root, p)).split(path.sep).join("/");
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel) || isIgnoredPath(rel)) return null;
  return rel;
}

export function parentDir(rel: string): string {
  const d = path.posix.dirname(rel);
  return d === "" ? "." : d;
}

function repoFs(repo: RepoView): FileSystem {
  return {
    isFile: (p) => {
      const rel = toRel(repo.root, p);
      return rel !== null && repo.hashFile(rel) !== null;
    },
    read: (p) => {
      const rel = toRel(repo.root, p);
      const t = rel === null ? null : repo.readText(rel);
      if (t === null) throw new Error(`cannot read ${p}`);
      return t;
    },
  };
}

export interface FreshRecordArgs {
  repo: RepoView;
  record: FileRecord | undefined;
  result: JestFileResult;
  globals: ReadonlySet<string>;
  envKey: string;
  salt: string;
  processEnv: Record<string, string | undefined>;
  commit: string;
  now: Date;
  previous: TestFileBaseline | undefined;
  /** The previous baseline's salt and envKey, to compare across salts. */
  previousSalt: string | undefined;
  previousEnvKey: string | undefined;
  flaky: boolean;
}

function sameMap(a: Record<string, string>, b: Record<string, string>): boolean {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

export function buildFileRecord(a: FreshRecordArgs): TestFileBaseline {
  const { repo, record, result } = a;
  const taints: string[] = [];
  if (!record) taints.push("recorder-not-attached: no record for this file");
  for (const t of record?.taints ?? []) taints.push(`${t.kind}: ${t.detail}`);

  // Widen with static imports (type-only imports are erased at runtime, PLAN 6.8).
  const reads = [path.join(repo.root, result.file), ...(record?.reads ?? [])];
  const closure = staticClosure(reads, repo.root, repoFs(repo));
  const inputs: Record<string, string> = {};
  for (const p of closure) {
    const rel = toRel(repo.root, p);
    if (rel === null || a.globals.has(rel)) continue;
    const h = repo.hashFile(rel);
    if (h !== null) inputs[rel] = h;
  }
  const testFileHash = repo.hashFile(result.file);
  if (testFileHash === null) taints.push("test file missing when building the baseline");

  // Listed directories plus every input's parent (A1): a sibling added next to an input,
  // which could shadow it in resolution, changes that directory's listing.
  const dirs = new Set<string>();
  for (const d of record?.listedDirs ?? []) {
    const rel = toRel(repo.root, d);
    dirs.add(rel ?? ".");
  }
  for (const rel of Object.keys(inputs)) dirs.add(parentDir(rel));
  const listedDirs: Record<string, string> = {};
  for (const d of [...dirs].sort()) {
    const h = repo.hashDir(d);
    if (h === null) taints.push(`listed directory missing: ${d}`);
    else listedDirs[d] = h;
  }

  const env = recordEnv(
    record?.envKeys ?? [],
    record?.envEnumerated ?? false,
    a.processEnv,
    a.salt,
  );
  if (env.taint) taints.push(env.taint);

  const fp = fingerprint({
    testFileHash: testFileHash ?? "",
    inputs,
    listedDirs,
    envKeys: env.envKeys,
    envKey: a.envKey,
  });
  const passed = result.status === "passed";
  let flaky = a.flaky || (a.previous?.flaky ?? false);
  let cleanStreak = 0;
  if (a.flaky || !passed) cleanStreak = 0;
  else if (
    a.previous &&
    a.previous.status === "passed" &&
    a.previousSalt !== undefined &&
    a.previousEnvKey === a.envKey &&
    sameMap(a.previous.inputs, inputs) &&
    sameMap(a.previous.listedDirs, listedDirs) &&
    sameMap(
      Object.fromEntries(Object.keys(a.previous.envKeys).map((k) => [k, ""])),
      Object.fromEntries(Object.keys(env.envKeys).map((k) => [k, ""])),
    ) &&
    changedEnvKeys(a.previous.envKeys, a.processEnv, a.previousSalt).length === 0
  )
    // Same fingerprint content; compared field by field because salts differ per baseline.
    cleanStreak = a.previous.cleanStreak + 1;
  else cleanStreak = 1;
  if (flaky && !a.flaky && cleanStreak >= FLAKY_CLEAN_STREAK) flaky = false;

  return {
    status: result.status,
    durationMs: result.durationMs,
    tests: result.tests,
    inputs,
    listedDirs,
    envKeys: env.envKeys,
    tainted: taints.length > 0 ? taints.join("; ") : null,
    flaky,
    cleanStreak,
    nondeterministic: scanNondeterminism(repo, Object.keys(inputs)),
    fingerprint: fp,
    recordedAtCommit: a.commit,
    recordedAtTime: a.now.toISOString(),
    reuseCount: 0,
  };
}

export function buildBaseline(args: BuildBaselineArgs): Baseline {
  const { repo, previous } = args;
  // A fresh salt per baseline (A2). Carried-forward records are re-salted from the current
  // env: select() only reused them because every current value matched the recording.
  const salt = randomBytes(16).toString("hex");
  const globalFiles = repo.globalInputFiles([]);
  const globals = new Set(globalFiles);
  const globalInputs: Record<string, string> = {};
  for (const g of globalFiles) {
    const h = repo.hashFile(g);
    if (h !== null) globalInputs[g] = h;
  }
  const records = new Map<string, FileRecord>();
  for (const r of args.records) {
    const rel = toRel(repo.root, r.testPath);
    if (rel !== null) records.set(rel, r);
  }
  const flaky = new Set(args.flakyFiles);
  const testFiles: Record<string, TestFileBaseline> = {};
  for (const result of args.results) {
    testFiles[result.file] = buildFileRecord({
      repo,
      record: records.get(result.file),
      result,
      globals,
      envKey: args.envKey,
      salt,
      processEnv: args.processEnv,
      commit: args.commit,
      now: args.now,
      previous: previous?.testFiles[result.file],
      previousSalt: previous?.salt,
      previousEnvKey: previous?.envKey,
      flaky: flaky.has(result.file),
    });
  }
  for (const file of args.reused) {
    const prev = previous?.testFiles[file];
    if (!prev || file in testFiles) continue;
    if (!previous || changedEnvKeys(prev.envKeys, args.processEnv, previous.salt).length > 0)
      continue;
    const env = recordEnv(Object.keys(prev.envKeys), false, args.processEnv, salt);
    const testFileHash = repo.hashFile(file);
    if (testFileHash === null || env.taint) continue;
    const fp = fingerprint({
      testFileHash,
      inputs: prev.inputs,
      listedDirs: prev.listedDirs,
      envKeys: env.envKeys,
      envKey: args.envKey,
    });
    testFiles[file] = {
      ...prev,
      envKeys: env.envKeys,
      fingerprint: fp,
      reuseCount: prev.reuseCount + 1,
    };
  }
  const shadow = previous?.shadow ?? { firstRunAt: args.now.toISOString(), runs: 0, escapes: 0 };
  return {
    schemaVersion: SCHEMA_VERSION,
    repo: args.repoName,
    commit: args.commit,
    createdAt: args.now.toISOString(),
    envKey: args.envKey,
    env: args.env,
    salt,
    globalInputs,
    testFiles,
    shadow: { ...shadow },
    repoDirs: repo.scanDirs ? repo.scanDirs() : {},
  };
}

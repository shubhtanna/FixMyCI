import type {
  Baseline,
  ReuseEntry,
  RunReason,
  SelectArgs,
  Selection,
  TestFileBaseline,
} from "./contract.js";
import { changedEnvKeys } from "./env.js";
import { fingerprint } from "./fingerprint.js";
import { MODULE_EXT, sha256 } from "./hash.js";

export const BASELINE_TTL_MS = 7 * 24 * 3600 * 1000;
export const NONDETERMINISTIC_TTL_MS = 24 * 3600 * 1000;
export const MAX_REUSES = 20;

type Verdict = { reason: RunReason } | { reuse: ReuseEntry };

/** Why everything must run, or null. Order matters only for the reported reason. */
export function fullRunReason(args: SelectArgs): string | null {
  const { baseline: b, repo, now } = args;
  if (b === null) return "no baseline";
  if (b.envKey !== args.envKey) return "environment changed (envKey differs)";
  const age = now.getTime() - Date.parse(b.createdAt);
  if (!(age <= BASELINE_TTL_MS)) return "baseline older than 7 days";
  const current = repo.globalInputFiles(args.extraGlobalPatterns);
  for (const g of [...new Set([...current, ...Object.keys(b.globalInputs)])].sort()) {
    if (repo.hashFile(g) !== (b.globalInputs[g] ?? null) || !current.includes(g))
      return `global: ${g}`;
  }
  return addedFileReason(b, args);
}

/**
 * Negative dependencies outside any test's listed directories (A1). Every directory's
 * module/subdirectory listing was hashed into the baseline (repoDirs). A directory whose
 * listing changed and that some test lists is handled per file (dir-changed). For any other
 * changed directory, a module file that is neither a known input, a global input nor a test
 * file could be resolved by someone in a way the recording never saw, so everything runs.
 * Deletions in an unlisted directory are harmless: no test read anything there.
 */
function addedFileReason(b: Baseline, args: SelectArgs): string | null {
  const { repo } = args;
  if (!b.repoDirs) return "baseline has no directory map";
  if (!repo.scanDirs || !repo.listDir) return "repository view cannot list directories";
  const listed = new Set<string>();
  const known = new Set<string>([
    ...Object.keys(b.globalInputs),
    ...Object.keys(b.testFiles),
    ...args.testFiles,
  ]);
  for (const t of Object.values(b.testFiles)) {
    for (const d of Object.keys(t.listedDirs)) listed.add(d);
    for (const f of Object.keys(t.inputs)) known.add(f);
  }
  const now = repo.scanDirs();
  for (const dir of Object.keys(now).sort()) {
    if (now[dir] === b.repoDirs[dir] || listed.has(dir)) continue;
    const names = repo.listDir(dir);
    if (names === null) return `cannot list directory: ${dir}`;
    for (const n of names.sort()) {
      if (n.endsWith("/") || !MODULE_EXT.test(n)) continue;
      const rel = dir === "." ? n : `${dir}/${n}`;
      if (!known.has(rel)) return `new file with no known dependents: ${rel}`;
    }
  }
  return null;
}

function sameOrDiff(
  recorded: Record<string, string>,
  current: (k: string) => string | null,
): string[] {
  return Object.keys(recorded)
    .filter((k) => current(k) !== recorded[k])
    .sort();
}

export function judgeFile(
  file: string,
  t: TestFileBaseline | undefined,
  b: Baseline,
  args: SelectArgs,
): Verdict {
  if (!t) return { reason: { kind: "new" } };
  if (t.tainted !== null) return { reason: { kind: "tainted", why: t.tainted } };
  if (t.flaky) return { reason: { kind: "flaky" } };
  if (t.status !== "passed") return { reason: { kind: "not-passed" } };
  const age = args.now.getTime() - Date.parse(t.recordedAtTime);
  if (!(age <= BASELINE_TTL_MS))
    return { reason: { kind: "expired", why: "recorded over 7 days ago" } };
  if (t.nondeterministic && !(age <= NONDETERMINISTIC_TTL_MS))
    return { reason: { kind: "expired", why: "nondeterministic, recorded over 24 h ago" } };
  if (t.reuseCount >= MAX_REUSES)
    return { reason: { kind: "expired", why: `reused ${t.reuseCount} times (cap ${MAX_REUSES})` } };
  const changed = sameOrDiff(t.inputs, (k) => args.repo.hashFile(k));
  if (!(file in t.inputs)) changed.push(file);
  if (changed.length > 0) return { reason: { kind: "changed", paths: changed } };
  const dirs = sameOrDiff(t.listedDirs, (k) => args.repo.hashDir(k));
  if (dirs.length > 0) return { reason: { kind: "dir-changed", dirs } };
  const keys = changedEnvKeys(t.envKeys, args.processEnv, b.salt);
  if (keys.length > 0) return { reason: { kind: "env-changed", keys } };
  // Integrity: the stored fingerprint must match the stored parts it claims to cover.
  const fp = fingerprint({
    testFileHash: t.inputs[file] as string,
    inputs: t.inputs,
    listedDirs: t.listedDirs,
    envKeys: t.envKeys,
    envKey: args.envKey,
  });
  if (fp !== t.fingerprint)
    return { reason: { kind: "changed", paths: ["(fingerprint mismatch)"] } };
  return {
    reuse: {
      file,
      fingerprint: t.fingerprint,
      baselineCommit: t.recordedAtCommit,
      inputsCompared: Object.keys(t.inputs).length + Object.keys(t.listedDirs).length,
    },
  };
}

/** Deterministic sample of reusable files (A4): order by sha256(seed, file). */
export function pickSample(files: string[], rate: number, seed: string): Set<string> {
  if (!(rate > 0) || files.length === 0) return new Set();
  const n = Math.min(files.length, Math.max(1, Math.round(rate * files.length)));
  const ranked = [...files].sort((a, b) => {
    const ha = sha256(`${seed}\0${a}`);
    const hb = sha256(`${seed}\0${b}`);
    return ha < hb ? -1 : ha > hb ? 1 : a < b ? -1 : 1;
  });
  return new Set(ranked.slice(0, n));
}

export function select(args: SelectArgs): Selection {
  const started = performance.now();
  const files = [...new Set(args.testFiles)].sort();
  const done = (s: Omit<Selection, "selectionMs">): Selection => ({
    ...s,
    selectionMs: Math.round((performance.now() - started) * 100) / 100,
  });
  let reason: string | null;
  try {
    reason = fullRunReason(args);
  } catch (e) {
    reason = `selection error: ${(e as Error).message}`;
  }
  const b = args.baseline;
  if (reason !== null || b === null) {
    const why = reason ?? "no baseline";
    return done({
      fullRunReason: why,
      run: files.map((file) => ({ file, reason: { kind: "new" } as RunReason })),
      reuse: [],
    });
  }
  const run: Selection["run"] = [];
  const reusable: ReuseEntry[] = [];
  for (const file of files) {
    const v = judgeFile(file, b.testFiles[file], b, args);
    if ("reuse" in v) reusable.push(v.reuse);
    else run.push({ file, reason: v.reason });
  }
  const sample = pickSample(
    reusable.map((r) => r.file),
    args.sampleRate,
    args.sampleSeed,
  );
  for (const file of sample) run.push({ file, reason: { kind: "sampled" } });
  run.sort((x, y) => (x.file < y.file ? -1 : 1));
  return done({ fullRunReason: null, run, reuse: reusable.filter((r) => !sample.has(r.file)) });
}

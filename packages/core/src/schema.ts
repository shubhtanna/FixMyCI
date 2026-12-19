import { z } from "zod";
import { type Baseline, SCHEMA_VERSION } from "./contract.js";

// Strict schemas: a baseline from the cache is untrusted input. Unknown fields or versions
// throw, and the caller falls back to a full run (PLAN 6.10).

const hex64 = z.string().regex(/^[0-9a-f]{64}$/);
const iso = z.iso.datetime();
const hashMap = z.record(z.string().min(1), hex64);
const status = z.enum(["passed", "failed", "skipped"]);

export const TestCaseResultSchema = z.strictObject({
  name: z.string(),
  status,
  durationMs: z.number().nonnegative(),
});

export const TestFileBaselineSchema = z.strictObject({
  status,
  durationMs: z.number().nonnegative(),
  tests: z.array(TestCaseResultSchema),
  inputs: hashMap,
  listedDirs: hashMap,
  envKeys: z.record(z.string().min(1), z.string()),
  tainted: z.string().nullable(),
  flaky: z.boolean(),
  cleanStreak: z.number().int().nonnegative(),
  nondeterministic: z.boolean(),
  fingerprint: hex64,
  recordedAtCommit: z.string(),
  recordedAtTime: iso,
  reuseCount: z.number().int().nonnegative(),
});

export const EnvInfoSchema = z.strictObject({
  os: z.string(),
  arch: z.string(),
  node: z.string(),
  jest: z.string(),
  runnerImage: z.string().nullable(),
  matrix: z.record(z.string(), z.unknown()),
});

export const BaselineSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  repo: z.string(),
  commit: z.string(),
  createdAt: iso,
  envKey: hex64,
  env: EnvInfoSchema,
  salt: z.string().regex(/^[0-9a-f]{32,}$/),
  globalInputs: hashMap,
  testFiles: z.record(z.string().min(1), TestFileBaselineSchema),
  shadow: z.strictObject({
    firstRunAt: iso,
    runs: z.number().int().nonnegative(),
    escapes: z.number().int().nonnegative(),
  }),
  repoDirs: hashMap.optional(),
});

/** Validates untrusted JSON. Throws with a short reason on anything unknown or malformed. */
export function parseBaseline(json: unknown): Baseline {
  if (typeof json === "string") json = JSON.parse(json);
  if (json !== null && typeof json === "object" && "schemaVersion" in json) {
    const v = (json as { schemaVersion: unknown }).schemaVersion;
    if (v !== SCHEMA_VERSION) throw new Error(`unknown baseline schemaVersion: ${String(v)}`);
  }
  const r = BaselineSchema.safeParse(json);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new Error(
      `malformed baseline at ${first?.path.join(".") ?? "?"}: ${first?.message ?? ""}`,
    );
  }
  return r.data as Baseline;
}

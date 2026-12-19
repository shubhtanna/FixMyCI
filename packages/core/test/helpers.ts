import type {
  BuildBaselineArgs,
  EnvInfo,
  FileRecord,
  JestFileResult,
  RepoView,
  SelectArgs,
} from "../src/index.js";
import { type Baseline, buildBaseline, computeEnvKey, createMemoryRepoView } from "../src/index.js";

export const ENV: EnvInfo = {
  os: "linux",
  arch: "x64",
  node: "22.23",
  jest: "30",
  runnerImage: null,
  matrix: {},
};
export const ENV_KEY = computeEnvKey(ENV, 1);
export const T0 = new Date("2026-12-01T00:00:00.000Z");

export const FILES: Record<string, string> = {
  "package.json": '{"name":"x"}',
  "jest.config.cjs": "module.exports = {};",
  "src/shared/money.js": "module.exports = (n) => n;",
  "src/a/a.js": 'module.exports = require("../shared/money");',
  "src/a/a.test.js": 'const a = require("./a"); test("a", () => {});',
  "src/b/b.js": 'module.exports = require("../shared/money");',
  "src/b/b.test.js": 'const b = require("./b"); test("b", () => {});',
  "src/c/c.js": "module.exports = 3;",
  "src/c/c.test.js": 'const c = require("./c"); test("c", () => {});',
};

export function rec(test: string, reads: string[], extra: Partial<FileRecord> = {}): FileRecord {
  return {
    format: 1,
    testPath: `/mem/${test}`,
    reads: reads.map((r) => `/mem/${r}`),
    listedDirs: [],
    envKeys: [],
    envEnumerated: false,
    taints: [],
    ...extra,
  };
}

export function passed(file: string, status: JestFileResult["status"] = "passed"): JestFileResult {
  return {
    file,
    status,
    durationMs: 10,
    tests: [{ name: "t", status, durationMs: 5 }],
    failureMessage: null,
  };
}

export const DEFAULT_RECORDS = [
  rec("src/a/a.test.js", ["src/a/a.test.js", "src/a/a.js", "src/shared/money.js"]),
  rec("src/b/b.test.js", ["src/b/b.test.js", "src/b/b.js", "src/shared/money.js"]),
  rec("src/c/c.test.js", ["src/c/c.test.js", "src/c/c.js"]),
];

export function base(
  files: Record<string, string> = FILES,
  over: Partial<BuildBaselineArgs> = {},
): { baseline: Baseline; repo: RepoView } {
  const repo = createMemoryRepoView(files);
  const records = over.records ?? DEFAULT_RECORDS;
  const baseline = buildBaseline({
    previous: null,
    repo,
    repoName: "o/r",
    commit: "c1",
    env: ENV,
    envKey: ENV_KEY,
    records,
    results: records.map((r) => passed(r.testPath.slice(5))),
    flakyFiles: [],
    reused: [],
    processEnv: {},
    now: T0,
    ...over,
  });
  return { baseline, repo };
}

export function sel(
  baseline: Baseline | null,
  files: Record<string, string>,
  over: Partial<SelectArgs> = {},
): SelectArgs {
  return {
    baseline,
    repo: createMemoryRepoView(files),
    testFiles: Object.keys(files).filter((f) => f.endsWith(".test.js")),
    envKey: ENV_KEY,
    processEnv: {},
    extraGlobalPatterns: [],
    now: new Date(T0.getTime() + 3600_000),
    sampleRate: 0,
    sampleSeed: "s",
    ...over,
  };
}

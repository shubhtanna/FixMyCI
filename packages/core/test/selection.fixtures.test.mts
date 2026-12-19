import * as fs from "node:fs";
import * as path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { fixturesRoot, recordFixture } from "../../jest-recorder/test/harness.mjs";
import {
  buildBaseline,
  computeEnvKey,
  createRepoView,
  type EnvInfo,
  select,
} from "../src/index.js";

// F7, F8, F11, F12 end to end: record a real Jest run with the recorder, build a baseline
// with every file passed, apply the scenario's change, and compare select() exactly.

interface Change {
  op: "write" | "delete" | "rename";
  path: string;
  to?: string;
  content?: string;
}
interface Scenario {
  change: Change[];
  expected: { fullRunReason: string | null; run: Record<string, unknown>; reuse: string[] };
}

const ENV: EnvInfo = {
  os: "linux",
  arch: "x64",
  node: "22",
  jest: "30",
  runnerImage: null,
  matrix: {},
};
const ENV_KEY = computeEnvKey(ENV, 1);
const FIXTURES = [
  "f7-shared-helper",
  "f8-delete-rename",
  "f11-shadowing-file",
  "f12-fixture-delete-rename",
];
// Inside fixtures/ so Node resolves jest from fixtures/node_modules.
const workRoot = fs.mkdtempSync(path.join(fixturesRoot, ".work-core-"));
afterAll(() => fs.rmSync(workRoot, { recursive: true, force: true }));

function listTests(root: string, rel = ""): string[] {
  const out: string[] = [];
  for (const d of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${d.name}` : d.name;
    if (d.name === "node_modules" || d.name.startsWith(".")) continue;
    if (d.isDirectory()) out.push(...listTests(root, r));
    else if (d.name.endsWith(".test.js")) out.push(r);
  }
  return out.sort();
}

describe.each(FIXTURES)("%s", (name) => {
  const src = path.join(fixturesRoot, name);
  const dir = path.join(workRoot, name);
  fs.cpSync(src, dir, { recursive: true, filter: (p) => !p.includes(`${path.sep}.ci-once`) });
  const scenario = JSON.parse(fs.readFileSync(path.join(dir, "scenario.json"), "utf8")) as Scenario;
  fs.rmSync(path.join(dir, "scenario.json"));
  const { records } = recordFixture(dir);
  const now = new Date();
  const baseline = buildBaseline({
    previous: null,
    repo: createRepoView(dir),
    repoName: "fixtures/" + name,
    commit: "base",
    env: ENV,
    envKey: ENV_KEY,
    records,
    results: records.map((r) => ({
      file: path.relative(dir, r.testPath).split(path.sep).join("/"),
      status: "passed" as const,
      durationMs: 1,
      tests: [],
      failureMessage: null,
    })),
    flakyFiles: [],
    reused: [],
    processEnv: {},
    now,
  });
  const args = () => ({
    baseline,
    repo: createRepoView(dir),
    testFiles: listTests(dir),
    envKey: ENV_KEY,
    processEnv: {},
    extraGlobalPatterns: [],
    now,
    sampleRate: 0,
    sampleSeed: "seed",
  });

  it("before the change: every file is reused", () => {
    const s = select(args());
    expect(s.fullRunReason).toBeNull();
    expect(s.run).toEqual([]);
    expect(s.reuse).toHaveLength(records.length);
  });

  it("after the change: selection matches scenario.json exactly", () => {
    for (const c of scenario.change) {
      const p = path.join(dir, c.path);
      if (c.op === "write") fs.writeFileSync(p, c.content ?? "");
      else if (c.op === "delete") fs.rmSync(p);
      else fs.renameSync(p, path.join(dir, c.to as string));
    }
    const s = select(args());
    expect(s.fullRunReason).toBe(scenario.expected.fullRunReason);
    expect(Object.fromEntries(s.run.map((r) => [r.file, r.reason]))).toEqual(scenario.expected.run);
    expect(s.reuse.map((r) => r.file).sort()).toEqual([...scenario.expected.reuse].sort());
  });
});

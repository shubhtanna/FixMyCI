import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type { FileRecord } from "../src/record.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, "..", "..", "..");
export const fixturesRoot = path.join(repoRoot, "fixtures");
const recorderBuild = path.join(repoRoot, "packages", "jest-recorder", "build");

export interface RecordRun {
  records: FileRecord[];
  ms: number;
}

/** Runs a fixture's Jest suite with the recorder attached and returns one record per file. */
export function recordFixture(dir: string, extraEnv: Record<string, string> = {}): RecordRun {
  const work = path.join(dir, ".ci-once");
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const config = path.join(work, "jest.record.config.cjs");
  fs.writeFileSync(
    config,
    `const base = require(${JSON.stringify(path.join(dir, "jest.config.cjs"))});
module.exports = { ...base, rootDir: ${JSON.stringify(dir)}, testEnvironment: ${JSON.stringify(
      path.join(recorderBuild, "environment.js"),
    )}, cacheDirectory: ${JSON.stringify(path.join(work, "jest-cache"))} };\n`,
  );
  const baseEnv = require_resolve("jest-environment-node", dir);
  const started = Date.now();
  execFileSync(process.execPath, [jestBin(dir), "--ci", "-c", config], {
    cwd: dir,
    stdio: "pipe",
    env: {
      ...process.env,
      ...extraEnv,
      CI_ONCE_PROJECT_ROOT: dir,
      CI_ONCE_RECORD_DIR: path.join(work, "records"),
      CI_ONCE_BASE_ENV: baseEnv,
      NODE_OPTIONS: `--require ${path.join(recorderBuild, "preload.js")}`,
    },
  });
  const ms = Date.now() - started;
  const recDir = path.join(work, "records");
  const records = fs
    .readdirSync(recDir)
    .map((f) => JSON.parse(fs.readFileSync(path.join(recDir, f), "utf8")) as FileRecord);
  return { records, ms };
}

/** The same suite without the recorder, for overhead comparisons. */
export function plainRun(dir: string): number {
  const started = Date.now();
  execFileSync(
    process.execPath,
    [jestBin(dir), "--ci", "--cacheDirectory", path.join(dir, ".ci-once", "plain-cache")],
    {
      cwd: dir,
      stdio: "pipe",
    },
  );
  return Date.now() - started;
}

function jestBin(dir: string): string {
  // jest's package.json "exports" hides bin/; resolve the package root and join.
  return path.join(path.dirname(require_resolve("jest/package.json", dir)), "bin", "jest.js");
}

function require_resolve(spec: string, from: string): string {
  return execFileSync(process.execPath, ["-p", `require.resolve(${JSON.stringify(spec)})`], {
    cwd: from,
  })
    .toString()
    .trim();
}

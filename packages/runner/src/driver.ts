// JestDriver: the orchestrator's view of Jest. The real one writes generated configs and spawns
// Jest; orchestrator tests inject a fake.
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type { ExecFn } from "./exec.js";
import {
  loadUserJestConfig,
  resolveBaseEnvironment,
  type UserJestConfig,
  writeJestConfig,
} from "./jest-config.js";
import { type JestRunOutcome, listTests, runJest } from "./jest-run.js";

export interface JestDriver {
  /** The user's raw Jest config (for detection and global inputs); null if not loaded. */
  config: Record<string, unknown> | null;
  /** Current test files, repo-relative. */
  listTests(): Promise<string[]>;
  /** Runs the given repo-relative files (null = every test file). */
  run(files: string[] | null, opts: { record: boolean; retry: boolean }): Promise<JestRunOutcome>;
}

export interface DriverOptions {
  root: string;
  workDir: string; // absolute .ci-once
  jestBin: string;
  processEnv: Record<string, string | undefined>;
  exec: ExecFn;
  clock: () => number;
  /** Folder with the recorder's built preload.js and environment.js. */
  recorderDir?: string;
}

export function defaultRecorderDir(): string {
  return path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    "jest-recorder",
    "build",
  );
}

export async function createJestDriver(o: DriverOptions): Promise<JestDriver> {
  const user: UserJestConfig = await loadUserJestConfig(o.root);
  const recorderDir = o.recorderDir ?? defaultRecorderDir();
  const write = (name: string, files: string[] | null, record: boolean) =>
    writeJestConfig({
      root: o.root,
      workDir: o.workDir,
      user,
      files,
      recorderEnv: record ? path.join(recorderDir, "environment.js") : null,
      name,
    });
  const base = { root: o.root, workDir: o.workDir, jestBin: o.jestBin, processEnv: o.processEnv };
  return {
    config: user.config,
    async listTests() {
      return listTests({ ...base, configPath: write("jest.full.config.cjs", null, false) }, o.exec);
    },
    async run(files, opts) {
      const abs = files?.map((f) => path.join(o.root, f)) ?? null;
      const configPath = opts.record
        ? write("jest.record.config.cjs", abs, true)
        : write(abs ? "jest.selected.config.cjs" : "jest.full.config.cjs", abs, false);
      const recording = opts.record
        ? {
            recordDir: path.join(o.workDir, "records"),
            preload: path.join(recorderDir, "preload.js"),
            baseEnv: resolveBaseEnvironment(o.root, user),
          }
        : null;
      return runJest({ ...base, configPath, recording }, o.exec, o.clock, {
        enabled: opts.retry,
        configFor: (retryFiles) => write("jest.retry.config.cjs", retryFiles, opts.record),
      });
    },
  };
}

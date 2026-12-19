// JestDriver: the orchestrator's view of Jest. The real one writes generated configs and spawns
// Jest; orchestrator tests inject a fake.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type { JestCommand } from "../../core/src/jest-command.js";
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
  /** Absolute path of the config file in use (a global input), or null. */
  configFile?: string | null;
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
  /** The parsed test command: config path, flags and env to reproduce on every run. */
  command?: JestCommand | null;
}

/** processEnv plus the command's own env assignments and node flags. */
export function commandEnv(
  base: Record<string, string | undefined>,
  command: JestCommand | null | undefined,
): Record<string, string | undefined> {
  if (!command) return base;
  const env = { ...base, ...command.env };
  if (command.nodeOptions.length > 0) {
    const own = command.nodeOptions.join(" ");
    env.NODE_OPTIONS = env.NODE_OPTIONS ? `${env.NODE_OPTIONS} ${own}` : own;
  }
  return env;
}

export function realRoot(root: string): string {
  try {
    return fs.realpathSync(root);
  } catch {
    return path.resolve(root);
  }
}

/** The config's rootDir, absolute: Jest resolves `<rootDir>` and relative paths against it. */
function configRootDir(user: UserJestConfig): string {
  return path.resolve(path.dirname(user.file), String(user.config.rootDir ?? "."));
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

export async function createJestDriver(given: DriverOptions): Promise<JestDriver> {
  // Jest reports real paths; a root reached through a symlink would make every path look
  // outside the project.
  const o = { ...given, root: realRoot(given.root) };
  const processEnv = commandEnv(o.processEnv, o.command);
  const user: UserJestConfig = await loadUserJestConfig(
    o.root,
    o.command?.config ?? null,
    processEnv,
  );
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
  const base = {
    root: o.root,
    workDir: o.workDir,
    jestBin: o.jestBin,
    processEnv,
    reporter: path.join(recorderDir, "reporter.js"),
  };
  return {
    config: { ...user.config, rootDir: configRootDir(user) },
    configFile: user.file,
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
      const extraArgs = o.command?.args ?? [];
      return runJest({ ...base, extraArgs, configPath, recording }, o.exec, o.clock, {
        enabled: opts.retry,
        configFor: (retryFiles) => write("jest.retry.config.cjs", retryFiles, opts.record),
      });
    },
  };
}

// The one place the Action touches packages/runner and packages/core. Keeping the coupling
// here means a signature change in the runner is a one-file fix.

import * as core from "@actions/core";
import type { EnvInfo, Mode } from "../packages/core/src/contract.js";
import { core as coreApi } from "../packages/core/src/index.js";
import {
  createJestDriver,
  type RunResult,
  runOnce,
  spawnExec,
} from "../packages/runner/src/index.js";
import { makeStore } from "./github.js";

export interface SelectedArgs {
  root: string;
  mode: Mode;
  testCommand: string;
  jestBin: string;
  trusted: boolean;
  forceFull: boolean;
  forceFullReason: string | null;
  extraGlobalPatterns: string[];
  repoName: string;
  commit: string;
  sampleRate: number;
  outDir: string;
  env: EnvInfo;
  /** dist/recorder: the runner's default path only works from the source tree. */
  recorderDir: string;
  token: string;
}

export async function runSelected(a: SelectedArgs): Promise<RunResult> {
  const { env, forceFullReason, recorderDir, token, ...opts } = a;
  core.debug(`ci-once: runOnce ${JSON.stringify(opts)}; forceFull because ${forceFullReason}`);
  const clock = () => performance.now();
  const processEnv = { ...process.env, CI_ONCE_RECORDER_DIR: recorderDir };
  return runOnce(opts, {
    core: coreApi,
    store: makeStore(token),
    exec: spawnExec,
    jest: (command) =>
      createJestDriver({
        root: a.root,
        workDir: a.outDir,
        jestBin: a.jestBin,
        processEnv,
        exec: spawnExec,
        clock,
        recorderDir,
        command,
      }),
    // No `repo` here: the runner builds its own view with the Jest config loaded, so files
    // the config references (setupFiles and similar) count as global inputs.
    env,
    processEnv,
    now: () => new Date(),
    clock,
    log: (m) => core.info(m),
  });
}

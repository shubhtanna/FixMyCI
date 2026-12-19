// Action entry point. Wiring only: selection and running live in packages/core and
// packages/runner. Rule: CI ONCE must never be the reason CI breaks, so every internal error
// runs the user's test command in full (fell-back=true, with the reason).

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "@actions/core";
import * as exec from "@actions/exec";
import type { RunReport } from "../packages/core/src/contract.js";
import { detect } from "./detect.js";
import { envInfo } from "./envinfo.js";
import { readEvent, sampleRateFor } from "./event.js";
import { runFull, shellArgs } from "./failsafe.js";
import { publish } from "./github.js";
import { readInputs } from "./inputs.js";
import { runSelected } from "./runner-bridge.js";

const here = path.dirname(fileURLToPath(import.meta.url));

function readJson(file: string | undefined): unknown {
  if (!file) return {};
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}

const shell = async (command: string, cwd: string): Promise<number> => {
  const [prog, args] = shellArgs(command);
  return exec.exec(prog, args, { cwd, ignoreReturnCode: true });
};

async function main(): Promise<void> {
  const workspace = process.env.GITHUB_WORKSPACE || process.cwd();
  // Fallbacks used if anything below throws before detection finishes.
  let root = workspace;
  let testCommand = core.getInput("test-command") || "npm test";
  let mode: RunReport["mode"] = "shadow";
  let report: RunReport;
  let wantComment = false;
  let token = "";
  let prNumber: number | null = null;
  let receipt: string | null = null;
  try {
    const inputs = readInputs((n) => core.getInput(n));
    mode = inputs.mode;
    wantComment = inputs.comment;
    token = inputs.githubToken;
    root = path.resolve(workspace, inputs.workingDirectory);
    const read = (rel: string) => {
      try {
        return readFileSync(path.join(root, rel), "utf8");
      } catch {
        return null;
      }
    };
    const det = detect(read, { testCommand: inputs.testCommand, jestBin: inputs.jestBin });
    testCommand = det.testCommand;
    const ev = readEvent(
      process.env.GITHUB_EVENT_NAME ?? "",
      process.env.GITHUB_REF ?? "",
      readJson(process.env.GITHUB_EVENT_PATH),
      mode,
    );
    prNumber = ev.prNumber;
    core.debug(`ci-once: detected ${JSON.stringify(det)}; event ${JSON.stringify(ev)}`);
    const skip = det.unsupported ?? ev.unsupported ?? inputs.matrixError;
    if (skip) {
      core.info(`CI ONCE: ${skip}`);
      report = await runFull(shell, testCommand, root, mode, skip);
    } else {
      const result = await runSelected({
        root,
        mode,
        testCommand,
        jestBin: det.jestBin,
        trusted: ev.trusted && mode !== "audit",
        forceFull: ev.forceFull,
        forceFullReason: ev.forceFullReason,
        extraGlobalPatterns: inputs.extraGlobalInputs,
        repoName: process.env.GITHUB_REPOSITORY ?? "local/repo",
        commit: process.env.GITHUB_SHA ?? "unknown",
        sampleRate: sampleRateFor(mode),
        outDir: path.join(root, ".ci-once"),
        env: envInfo(root, inputs.matrix),
        // dist/recorder, shipped next to the bundle by scripts/build-dist.mjs.
        recorderDir: process.env.CI_ONCE_RECORDER_DIR || path.join(here, "recorder"),
        token,
      });
      report = result.report;
      receipt = result.receipt;
    }
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    core.warning(`CI ONCE hit an internal error and is running your full test command: ${why}`);
    core.debug(err instanceof Error && err.stack ? err.stack : why);
    report = await runFull(shell, testCommand, root, mode, `internal error: ${why}`);
  }

  await publish(report, { root, wantComment, token, prNumber, receipt }).catch((e: unknown) =>
    core.warning(`CI ONCE could not publish its receipt: ${String(e)}`),
  );
  if (!report.passed) core.setFailed(`Tests failed (CI ONCE: ${report.reason})`);
}

main().catch((err: unknown) => {
  // Reached only if even the fail-safe could not launch the test command.
  core.setFailed(
    `CI ONCE could not run your test command at all: ${err instanceof Error ? err.message : String(err)}`,
  );
});

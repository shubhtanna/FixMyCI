// The fail-safe (PLAN 6.10): run the user's test command in full, as they would without
// CI ONCE. Used for any internal error and for projects or events CI ONCE does not handle.

import type { Mode, RunReport } from "../packages/core/src/contract.js";

export type ShellExec = (command: string, cwd: string) => Promise<number>;

export function shellArgs(
  command: string,
  platform: string = process.platform,
): [string, string[]] {
  return platform === "win32"
    ? ["cmd.exe", ["/d", "/s", "/c", command]]
    : ["bash", ["-c", command]];
}

export async function runFull(
  exec: ShellExec,
  command: string,
  cwd: string,
  mode: Mode,
  reason: string,
  now: () => number = Date.now,
): Promise<RunReport> {
  const t0 = now();
  const code = await exec(command, cwd);
  const passed = code === 0;
  return {
    mode,
    fellBack: true,
    reason,
    testFiles: { total: 0, run: 0, reused: 0 },
    tests: { total: 0, run: 0, reused: 0 },
    wallMs: now() - t0,
    fullRunEstimateMs: 0,
    billedMinutesSavedEstimate: 0,
    dollarsSavedEstimate: 0,
    escapes: 0,
    sampled: 0,
    selectionMs: 0,
    baseline: null,
    failedTests: passed ? 0 : 1,
    passed,
  };
}

// The only place the runner spawns processes. Everything else takes an ExecFn, so tests can
// fake Jest without starting it.
import { spawn } from "node:child_process";

export interface ExecOptions {
  cwd: string;
  env: Record<string, string | undefined>;
  /** Run `command` through the shell (the user's test-command); args must then be empty. */
  shell?: boolean;
  /** Stream output to this process's stdout/stderr as well as capturing it. */
  inherit?: boolean;
}

export interface ExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export type ExecFn = (command: string, args: string[], options: ExecOptions) => Promise<ExecResult>;

export const spawnExec: ExecFn = (command, args, options) =>
  new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env as NodeJS.ProcessEnv,
      shell: options.shell ?? false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => {
      stdout += d.toString();
      if (options.inherit) process.stdout.write(d);
    });
    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString();
      if (options.inherit) process.stderr.write(d);
    });
    // A spawn failure (binary missing) is a non-zero exit, never a pass.
    child.on("error", (err) => resolve({ exitCode: 127, stdout, stderr: stderr + String(err) }));
    child.on("close", (code) => resolve({ exitCode: code ?? 1, stdout, stderr }));
  });

/** Splits a command string like "npx jest --maxWorkers=4" into program and arguments. */
export function splitCommand(cmd: string): { program: string; args: string[] } {
  const parts = cmd.trim().split(/\s+/).filter(Boolean);
  const program = parts.shift();
  if (!program) throw new Error("empty jest command");
  return { program, args: parts };
}

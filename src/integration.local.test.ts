// PLAN Phase 5 exit: run the bundled Action (dist/index.js) against a copy of demo/orange with a
// simulated GitHub environment and a local cache folder. Slow (each Orange run takes minutes),
// so it runs only with CI_ONCE_INTEGRATION=1:
//   node scripts/build-dist.mjs && CI_ONCE_INTEGRATION=1 npx vitest run src/integration.local.test.ts
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "..");
const orange = path.join(repoRoot, "demo/orange");
const enabled = process.env.CI_ONCE_INTEGRATION === "1";

function parseOutputs(file: string): Record<string, string> {
  // GITHUB_OUTPUT uses heredoc blocks: name<<DELIM \n value \n DELIM
  const out: Record<string, string> = {};
  const lines = readFileSync(file, "utf8").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = /^([^<]+)<<(.+)$/.exec(lines[i] ?? "");
    if (!m) continue;
    const val: string[] = [];
    for (i++; i < lines.length && lines[i] !== m[2]; i++) val.push(lines[i] ?? "");
    out[m[1] as string] = val.join("\n");
  }
  return out;
}

function runAction(
  ws: string,
  tmp: string,
  name: string,
  event: string,
  ref: string,
  payload: object,
) {
  const dir = path.join(tmp, name);
  mkdirSync(dir, { recursive: true });
  const eventPath = path.join(dir, "event.json");
  writeFileSync(eventPath, JSON.stringify(payload));
  const outFile = path.join(dir, "output");
  const summary = path.join(dir, "summary.md");
  writeFileSync(outFile, "");
  writeFileSync(summary, "");
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? os.homedir(),
    CI: "true",
    GITHUB_ACTIONS: "true",
    GITHUB_EVENT_NAME: event,
    GITHUB_EVENT_PATH: eventPath,
    GITHUB_REF: ref,
    GITHUB_SHA: "0123456789abcdef0123456789abcdef01234567",
    GITHUB_REPOSITORY: "local/orange",
    GITHUB_WORKSPACE: ws,
    GITHUB_RUN_ID: "1",
    GITHUB_RUN_ATTEMPT: "1",
    GITHUB_OUTPUT: outFile,
    GITHUB_STEP_SUMMARY: summary,
    RUNNER_TEMP: path.join(tmp, "runner-temp"),
    CI_ONCE_LOCAL_CACHE_DIR: path.join(tmp, "cache"),
    INPUT_MODE: "shadow",
    "INPUT_WORKING-DIRECTORY": ".",
    INPUT_COMMENT: "false",
  };
  const r = spawnSync(process.execPath, [path.join(repoRoot, "dist/index.js")], {
    cwd: ws,
    env,
    encoding: "utf8",
    timeout: 12 * 60_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    status: r.status,
    log: `${r.stdout}\n${r.stderr}`,
    outputs: parseOutputs(outFile),
    summary: readFileSync(summary, "utf8"),
  };
}

describe.skipIf(!enabled)("Action, local integration on Orange", () => {
  it("records on a push to main, then survives a corrupt baseline", {
    timeout: 30 * 60_000,
  }, () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "ci-once-int-"));
    const ws = path.join(tmp, "orange");
    cpSync(orange, ws, {
      recursive: true,
      filter: (s) => !s.includes(`${path.sep}node_modules`) && !s.includes(`${path.sep}.ci-once`),
    });
    symlinkSync(path.join(orange, "node_modules"), path.join(ws, "node_modules"), "dir");
    spawnSync("git", ["init", "-q", "-b", "main"], { cwd: ws });
    spawnSync("git", ["add", "-A"], { cwd: ws });
    spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"], {
      cwd: ws,
    });

    const repo = { repository: { default_branch: "main" }, head_commit: { message: "init" } };
    const first = runAction(ws, tmp, "push", "push", "refs/heads/main", repo);
    expect(first.status, first.log.slice(-4000)).toBe(0);
    expect(first.outputs["fell-back"], first.log.slice(-4000)).toBe("false");
    expect(Number(first.outputs["test-files-run"])).toBeGreaterThan(0);
    expect(first.summary).toContain("CI ONCE");
    const saved = readdirSync(path.join(tmp, "cache"));
    expect(saved.length).toBe(1);

    // Corrupt the stored baseline: the Action must still give the right job result.
    for (const f of saved) writeFileSync(path.join(tmp, "cache", f), "not gzip at all");
    const pr = runAction(ws, tmp, "pr", "pull_request", "refs/pull/1/merge", {
      repository: { default_branch: "main" },
      pull_request: { number: 1, labels: [] },
    });
    expect(pr.status, pr.log.slice(-4000)).toBe(0);
    const ran = Number(pr.outputs["test-files-run"]);
    const fullRun =
      pr.outputs["fell-back"] === "true" || ran === Number(first.outputs["test-files-run"]);
    expect(fullRun, JSON.stringify(pr.outputs)).toBe(true);
    expect(pr.outputs["tests-reused"]).toBe("0");
  });
});

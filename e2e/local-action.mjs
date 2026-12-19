// Runs the bundled Action (dist/index.js) on a local folder with a simulated GitHub environment
// and a local cache folder, the way the Actions runner would. Used by the real-world replay
// (Phase 9) and for manual checks on any project:
//
//   node e2e/local-action.mjs <project-dir> --event push|pull_request --mode shadow|enforce \
//     [--cache <dir>] [--sha <sha>] [--out <dir>] [--input name=value ...]
//
// Prints one JSON line: exit status, the Action's outputs and the would-reuse count from proof.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");

export function parseOutputs(file) {
  // GITHUB_OUTPUT uses heredoc blocks: name<<DELIM \n value \n DELIM
  const out = {};
  const lines = readFileSync(file, "utf8").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = /^([^<]+)<<(.+)$/.exec(lines[i] ?? "");
    if (!m) continue;
    const val = [];
    for (i++; i < lines.length && lines[i] !== m[2]; i++) val.push(lines[i] ?? "");
    out[m[1]] = val.join("\n");
  }
  return out;
}

/** Runs the Action once. `opts`: event, mode, cache, sha, out, inputs, message, quiet. */
export function runAction(ws, opts) {
  const out = opts.out ?? mkdtempSync(path.join(os.tmpdir(), "ci-once-local-"));
  mkdirSync(out, { recursive: true });
  const isPush = opts.event === "push";
  const payload = isPush
    ? { repository: { default_branch: "main" }, head_commit: { message: opts.message ?? "" } }
    : { repository: { default_branch: "main" }, pull_request: { number: 1, labels: [] } };
  const eventPath = path.join(out, "event.json");
  writeFileSync(eventPath, JSON.stringify(payload));
  const outFile = path.join(out, "output");
  const summary = path.join(out, "summary.md");
  writeFileSync(outFile, "");
  writeFileSync(summary, "");
  const inputs = {};
  for (const [k, v] of Object.entries(opts.inputs ?? {})) inputs[`INPUT_${k.toUpperCase()}`] = v;
  const env = {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? os.homedir(),
    CI: "true",
    GITHUB_ACTIONS: "true",
    GITHUB_EVENT_NAME: opts.event,
    GITHUB_EVENT_PATH: eventPath,
    GITHUB_REF: isPush ? "refs/heads/main" : "refs/pull/1/merge",
    GITHUB_SHA: opts.sha ?? "0123456789abcdef0123456789abcdef01234567",
    GITHUB_REPOSITORY: "local/replay",
    GITHUB_WORKSPACE: ws,
    GITHUB_RUN_ID: String(Date.now()),
    GITHUB_RUN_ATTEMPT: "1",
    GITHUB_OUTPUT: outFile,
    GITHUB_STEP_SUMMARY: summary,
    RUNNER_TEMP: path.join(out, "runner-temp"),
    CI_ONCE_LOCAL_CACHE_DIR: opts.cache ?? path.join(out, "cache"),
    INPUT_MODE: opts.mode ?? "shadow",
    "INPUT_WORKING-DIRECTORY": ".",
    INPUT_COMMENT: "false",
    ...inputs,
  };
  const started = Date.now();
  const r = spawnSync(process.execPath, [path.join(repoRoot, "dist/index.js")], {
    cwd: ws,
    env,
    encoding: "utf8",
    timeout: 30 * 60_000,
    maxBuffer: 256 * 1024 * 1024,
  });
  writeFileSync(path.join(out, "log.txt"), `${r.stdout}\n${r.stderr}`);
  const proofFile = path.join(ws, ".ci-once", "proof.json");
  const proof = existsSync(proofFile) ? JSON.parse(readFileSync(proofFile, "utf8")) : null;
  return {
    status: r.status,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    outputs: parseOutputs(outFile),
    wouldReuse: proof?.wouldReuse?.length ?? null,
    summary: readFileSync(summary, "utf8"),
    out,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [ws, ...rest] = process.argv.slice(2);
  if (!ws) throw new Error("usage: node e2e/local-action.mjs <project-dir> [options]");
  const opts = { event: "pull_request", inputs: {} };
  for (let i = 0; i < rest.length; i += 2) {
    const [flag, val] = [rest[i], rest[i + 1]];
    if (flag === "--input") {
      const eq = val.indexOf("=");
      opts.inputs[val.slice(0, eq)] = val.slice(eq + 1);
    } else opts[flag.replace(/^--/, "")] = val;
  }
  const res = runAction(path.resolve(ws), opts);
  const { summary, ...rest2 } = res;
  console.log(JSON.stringify(rest2));
  if (process.env.SHOW_SUMMARY) console.log(summary);
}

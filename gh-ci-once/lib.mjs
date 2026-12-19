// Pure logic for `gh ci-once`: decide what to change in a repo's workflows, without touching
// disk. Plain ESM JavaScript (no build step) so the extension installs straight from a repo
// with `gh extension install`. Workflows are edited line by line, not re-serialised, so the
// user's comments, ordering and formatting survive (see docs/DECISIONS.md D10).

export const DEFAULT_ACTION = "shubhtanna/FixMyCI@v1";
export const BRANCH = "ci-once/install";

// Test commands CI ONCE can take over. Anything else is left alone (never guess).
const TEST_RE =
  /^(?:npm (?:test|t|run test|run-script test)|yarn(?: run)? test|pnpm(?: run)? test|npx jest|yarn jest|pnpm(?: exec)? jest|jest)(?:\s.*)?$/;
// Commands the Action detects on its own: no `test-command` input needed.
const PLAIN = new Set([
  "npm test",
  "npm t",
  "npm run test",
  "yarn test",
  "yarn run test",
  "pnpm test",
  "pnpm run test",
]);
// Step keys that are invalid or meaningless on a `uses:` step.
const DROP = new Set(["run", "shell", "working-directory", "uses", "with"]);

const indentOf = (l) => l.length - l.trimStart().length;
const blank = (l) => l.trim() === "" || l.trim().startsWith("#");
const unquote = (s) =>
  s
    .replace(/\s+#.*$/, "")
    .trim()
    .replace(/^(['"])(.*)\1$/, "$2");

/** True when package.json text shows a Jest project. */
export function usesJest(pkgText) {
  if (!pkgText) return false;
  let pkg;
  try {
    pkg = JSON.parse(pkgText);
  } catch {
    return false;
  }
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  return "jest" in deps || /\bjest\b/.test(pkg.scripts?.test ?? "");
}

/** Already installed: any step uses this Action (any owner or ref). */
export function hasCiOnce(text) {
  return /uses:\s*['"]?[\w.-]+\/(?:FixMyCI|ci-once)(?:@|\s|$)/im.test(text);
}

function parseStep(lines, runIdx) {
  const runLine = lines[runIdx] ?? "";
  const dashed = /^(\s*)- run:/.exec(runLine);
  let dash;
  let start = runIdx;
  if (dashed) dash = dashed[1].length;
  else {
    const keyIndent = indentOf(runLine);
    for (let j = runIdx - 1; j >= 0; j--) {
      const l = lines[j] ?? "";
      if (blank(l)) continue;
      if (indentOf(l) === keyIndent - 2 && l.trimStart().startsWith("- ")) {
        start = j;
        break;
      }
      if (indentOf(l) < keyIndent) return null;
    }
    if (start === runIdx) return null;
    dash = keyIndent - 2;
  }
  let end = start + 1;
  while (end < lines.length && (blank(lines[end] ?? "") || indentOf(lines[end] ?? "") > dash))
    end++;
  while (end > start + 1 && blank(lines[end - 1] ?? "")) end--;
  const key = dash + 2;
  const entries = [];
  for (let j = start; j < end; j++) {
    const l = lines[j] ?? "";
    const text = j === start ? l.slice(dash + 2) : l.slice(key);
    if (j === start || (!blank(l) && indentOf(l) === key)) {
      const m = /^([\w-]+):\s*(.*)$/.exec(text);
      if (!m) return null;
      entries.push({ key: m[1], value: m[2], text, nested: [] });
    } else entries.at(-1)?.nested.push(l);
  }
  return { start, end, dash, key, entries };
}

function runCommand(entry) {
  const v = entry.value.trim();
  if (/^[|>]/.test(v)) {
    const body = entry.nested.map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    return body.length === 1 ? body[0] : null;
  }
  return unquote(v);
}

// Whether the job holding line `idx` has a matrix: then each matrix cell needs its own baseline.
function jobHasMatrix(lines, idx) {
  let steps = -1;
  for (let j = idx; j >= 0; j--) {
    if (/^\s*steps:\s*$/.test(lines[j] ?? "")) {
      steps = j;
      break;
    }
  }
  if (steps < 0) return false;
  const si = indentOf(lines[steps] ?? "");
  let job = steps;
  while (job > 0 && (blank(lines[job] ?? "") || indentOf(lines[job] ?? "") >= si)) job--;
  const ji = indentOf(lines[job] ?? "");
  for (let j = job + 1; j < lines.length; j++) {
    const l = lines[j] ?? "";
    if (!blank(l) && indentOf(l) <= ji) break;
    if (/^\s*matrix:/.test(l)) return true;
  }
  return false;
}

/**
 * Rewrites every Jest test step in one workflow into a CI ONCE step.
 * Returns { text, steps: [{ command, workingDirectory }], skipped: [reason] }.
 */
export function rewriteWorkflow(text, opts = {}) {
  const action = opts.action ?? DEFAULT_ACTION;
  const lines = text.split("\n");
  const steps = [];
  const skipped = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!/^\s*(- )?run:/.test(lines[i] ?? "")) continue;
    const step = parseStep(lines, i);
    if (!step) continue;
    const run = step.entries.find((e) => e.key === "run");
    if (!run) continue;
    const cmd = runCommand(run);
    if (cmd === null) {
      if (/\bjest\b|\b(npm|yarn|pnpm)( run)? test\b/.test(run.nested.join("\n")))
        skipped.push(`line ${i + 1}: multi-line run block with tests; edit it by hand`);
      continue;
    }
    if (!TEST_RE.test(cmd)) continue;
    const wdEntry = step.entries.find((e) => e.key === "working-directory");
    const wd = wdEntry ? unquote(wdEntry.value) : ".";
    const pad = " ".repeat(step.key);
    const kept = step.entries.filter((e) => !DROP.has(e.key));
    const name = kept.find((e) => e.key === "name");
    const ordered = [
      name ?? { text: "name: Test (CI ONCE)", nested: [] },
      ...kept.filter((e) => e !== name),
      { text: `uses: ${action}`, nested: [] },
    ];
    const withLines = [];
    if (wdEntry) withLines.push(`working-directory: ${wdEntry.value.trim()}`);
    if (!PLAIN.has(cmd)) withLines.push(`test-command: ${JSON.stringify(cmd)}`);
    if (jobHasMatrix(lines, i)) withLines.push("matrix: ${{ toJSON(matrix) }}");
    if (opts.mode) withLines.push(`mode: ${opts.mode}`);
    if (withLines.length)
      ordered.push({ text: "with:", nested: withLines.map((w) => `${pad}  ${w}`) });
    const out = ordered.flatMap((e, n) => [
      n === 0 ? `${" ".repeat(step.dash)}- ${e.text}` : `${pad}${e.text}`,
      ...e.nested,
    ]);
    lines.splice(step.start, step.end - step.start, ...out);
    steps.unshift({ command: cmd, workingDirectory: wd });
    i = step.start;
  }
  return { text: lines.join("\n"), steps, skipped };
}

/** Package manager from lockfiles present at the project root. */
export function packageManager(files) {
  if (files.includes("pnpm-lock.yaml")) return "pnpm";
  if (files.includes("yarn.lock")) return "yarn";
  return "npm";
}

/** A complete workflow, for repos with Jest but no workflow at all. */
export function newWorkflow({ pm = "npm", branch = "main", action = DEFAULT_ACTION, mode } = {}) {
  const install = {
    npm: "npm ci",
    yarn: "yarn install --frozen-lockfile",
    pnpm: "pnpm install --frozen-lockfile",
  }[pm];
  const modeExpr = mode ?? "${{ github.event_name == 'schedule' && 'audit' || 'shadow' }}";
  return `name: test
on:
  push:
    branches: [${branch}]
  pull_request:
  merge_group:
  schedule:
    - cron: "17 3 * * *" # nightly audit: full run that checks every reuse decision

permissions:
  contents: read
  actions: write # optional: lets CI ONCE prune its old baselines from the Actions cache

concurrency:
  group: test-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
${pm === "pnpm" ? "      - uses: pnpm/action-setup@v4\n" : ""}      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: ${pm} }
      - run: ${install}
      - uses: ${action}
        with:
          # shadow (default) runs everything and reports what it would reuse.
          # Switch to enforce once the receipt shows 0 escapes.
          mode: "${modeExpr}"
`;
}

/**
 * Plans the change for one repo. `repo` gives { workflows: {path: text}, read(path), files(dir) }.
 * Returns { status, writes: {path: text}, notes: [string] }.
 * status: installed | already | no-jest | no-test-step | changed | created
 */
export function planRepo(repo, opts = {}) {
  const notes = [];
  const flows = Object.entries(repo.workflows);
  if (flows.some(([, t]) => hasCiOnce(t))) return { status: "already", writes: {}, notes };
  const writes = {};
  for (const [file, text] of flows) {
    const r = rewriteWorkflow(text, opts);
    notes.push(...r.skipped.map((s) => `${file} ${s}`));
    const ok = r.steps.filter((s) => usesJest(repo.read(`${s.workingDirectory}/package.json`)));
    if (ok.length === 0) continue;
    if (ok.length < r.steps.length) {
      notes.push(`${file}: some test steps are not Jest projects; edit by hand`);
      continue;
    }
    writes[file] = r.text;
    for (const s of ok) notes.push(`${file}: replaced \`${s.command}\` (${s.workingDirectory})`);
  }
  if (Object.keys(writes).length) return { status: "changed", writes, notes };
  if (!usesJest(repo.read("./package.json"))) return { status: "no-jest", writes, notes };
  if (flows.length) {
    notes.push(
      "found workflows but no plain Jest test step; add the `uses:` line by hand or use --create",
    );
    if (!opts.create) return { status: "no-test-step", writes, notes };
  }
  const file = ".github/workflows/ci-once.yml";
  writes[file] = newWorkflow({
    pm: packageManager(repo.files(".")),
    branch: opts.branch,
    action: opts.action,
    mode: opts.mode,
  });
  notes.push(`${file}: created`);
  return { status: "created", writes, notes };
}

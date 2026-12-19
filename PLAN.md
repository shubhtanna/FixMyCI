# CI ONCE: the complete build prompt (v2)

> How to use: open an empty folder in Claude Code and paste this entire file as your first message, or save it as `PLAN.md` and say "Read PLAN.md and execute it." Claude Code works through every phase on its own, checks its own work, and stops only at the **human gates** in section 3.

---

## 1. Mission

Build **CI ONCE**, a GitHub Action that makes CI run only the tests a change can affect and reuses earlier passing results for every test whose inputs are byte-for-byte unchanged, with written proof for every reuse. Take it from an empty folder to a **public, documented, installable product**, with a demo and real measured numbers.

You are acting as a senior engineer with deep knowledge of Git internals, GitHub Actions, Node.js and Jest. The user will not read or write code. You own the design, implementation, testing, documentation and launch. Write for an audience of engineers who will try to break it.

### The one-sentence promise

"Change one line in your workflow. Get the same safety as a full run, at a fraction of the minutes."

### The core insight

A test's result is a function of its inputs: the code it loads, the files it reads, the dependency versions, its configuration and the runtime. Record those inputs on a trusted full run. Later, if a test's inputs are identical, its old result still holds. Bazel offers this guarantee only after teams hand-write build files. CI ONCE gets it automatically, by observing what each test actually touched.

---

## 2. Operating rules for you (Claude Code)

1. **Work autonomously, phase by phase, in order.** Don't wait for approval between phases. Stop only at the human gates in section 3.
2. **Every phase has exit checks.** Run them. If a check fails, fix it before moving on. Never weaken, skip or delete a check or test to make it pass.
3. **Correctness first.** CI ONCE must never report a pass for a test that could fail. When unsure, run the test. The worst acceptable outcome is today's speed. A wrong green is never acceptable.
4. **Check current documentation** for Jest, GitHub Actions, `@actions/*` packages, the Actions cache and GitHub Marketplace before using any flag, limit or API. Don't rely on memory. Record each doc-based decision in `docs/DECISIONS.md` with the URL and date.
5. **Spikes before commitments.** Where this plan says SPIKE, build the smallest experiment that answers the question, record the result in `docs/DECISIONS.md`, then choose the path the result supports.
6. **Keep a log.** Maintain `PROGRESS.md`: for each phase, what was built, the commands run, key output (trimmed), the exit check results and open issues. Commit after each phase with a clear message.
7. **When stuck:** after three genuinely different attempts at the same problem, write the problem, the attempts and the evidence to `BLOCKERS.md`, take the documented fallback in this plan, and continue.
8. **Dependencies:** allowed without asking: `typescript`, `tsx`, `vitest` (for CI ONCE's own unit tests), `jest` and `ts-jest` (inside the demo and fixtures only), `@actions/core`, `@actions/cache`, `@actions/artifact`, `@actions/github`, `@actions/exec`, `@vercel/ncc`, `fast-glob`, `picomatch`, `zod`. Anything else: write the justification in `docs/DECISIONS.md` first, prefer the standard library, and keep the bundle small.
9. **Style:** TypeScript strict mode, Node 20+, ESM. Files under 300 lines. Pure functions in `core`, with side effects at the edges. Comments explain why, not what.
10. **Honesty in output:** every number in the README, the report and the pitch must come from a real run recorded in `PROGRESS.md`. Label estimates as estimates.

---

## 3. Human gates (the only times you stop)

Stop, explain exactly what you need in plain words, and wait, only for these:

| Gate                        | When           | What the user does                                                                                                              |
| --------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| G1: GitHub access           | Before Phase 6 | Runs `gh auth login` in the terminal, if `gh auth status` fails                                                                 |
| G2: Create repos            | Phase 6        | Confirms the names for one **public** repo (`ci-once`) and one **private** sandbox repo (`ci-once-sandbox`) under their account |
| G3: Make public and release | Phase 10       | Confirms the repo is ready to be public and tagged `v1.0.0`                                                                     |
| G4: Marketplace listing     | Phase 10       | Clicks through GitHub's Marketplace publishing form and agreement in the browser. You give exact steps                          |
| G5 (optional): npm          | Phase 10       | Runs `npm login`, only if they want the CLI on npm                                                                              |

Never ask for, print or store tokens or passwords. Never use `pull_request_target`. Never spend money. Public repos use GitHub's free standard runners.

---

## 4. Critique of the previous plan (v1), and how v2 fixes it

Read this. It explains decisions you must not undo.

| #   | Flaw in v1                                                                                                            | Fix in v2                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1   | The safety audit had no failing tests, so it could never detect a miss. An all-green suite proves nothing             | **Mutation audit:** inject known breaking changes and confirm every affected failing test is selected (Phase 8)        |
| 2   | It relied on line coverage from TypeScript transforms, which is fragile through source maps                           | Record **which files were loaded at all** (file-level, conservative) and prove it by a spike (Phase 2)                 |
| 3   | It patched `fs` inside tests, which misses reads Jest itself makes, such as snapshot files                            | Snapshot files and every Jest-config-referenced file are explicit inputs                                               |
| 4   | Child processes, network and environment variables were only half handled                                             | Detect these and mark the test **tainted**, so it's never reused. Recorded env keys go into the fingerprint            |
| 5   | Global inputs were missing: setup files, `moduleNameMapper` targets, `patches/`, `.nvmrc`, Babel config               | An explicit global-inputs list, changes to which force a full run                                                      |
| 6   | If CI ONCE itself crashed, the user's CI broke                                                                        | **Fail safe:** any internal error runs the user's full test command and says so                                        |
| 7   | No plan for large file lists on the command line                                                                      | Pass the selection through a generated Jest config, not command-line arguments                                         |
| 8   | No handling for matrix builds or OS and Node differences                                                              | The environment fingerprint includes OS, architecture, Node version and matrix values. Baselines are separated per leg |
| 9   | Cache eviction and size limits were ignored                                                                           | Baselines are compressed and size-checked. A missing baseline means a full run                                         |
| 10  | No merge queue support                                                                                                | Handle the `merge_group` event like a pull request                                                                     |
| 11  | Demo numbers came from tests padded with `sleep`, which judges distrust                                               | Also validate on a **real open-source repo** (Phase 9)                                                                 |
| 12  | Selection worked per file, but reporting said "tests", which was inconsistent                                         | Reuse happens per test file. Reports show both test files and individual tests, clearly labelled                       |
| 13  | No versioning of the baseline format                                                                                  | A `schemaVersion` field. An unknown version means a full run                                                           |
| 14  | No end-to-end test of the real Action on GitHub                                                                       | A sandbox repo plus a script that pushes scripted commits and reads the results with `gh`                              |
| 15  | Publishing steps were missing: `dist/` bundling, major-version tags, Marketplace rules, README, license, landing page | Phase 10 covers all of it                                                                                              |
| 16  | "Minutes saved" was presented as exact billing                                                                        | Label it an estimate: the sum of reused tests' baseline durations                                                      |
| 17  | Flaky tests were mentioned but never detected                                                                         | Tests are retried once on failure in baseline runs. A test that flips is flaky and never reused                        |
| 18  | The baseline could be restored from an unrelated older commit                                                         | Safe by design, because fingerprints compare content, not history. Document and test this                              |
| 19  | No observability                                                                                                      | Debug logs behind `ACTIONS_STEP_DEBUG`, a `report.json` and action outputs                                             |
| 20  | No MVP cut line for the hackathon                                                                                     | Phases 0–8 are the hackathon MVP. Phases 9–11 are the public launch                                                    |

### Other ways this prompt could have been designed, and why this one was chosen

- **Phase-by-phase with a stop after each:** safest, but needs the user at every step. Rejected, because the user won't review code.
- **Spec and tests first, then build:** strong for correctness. **Adopted inside each phase:** write the unit tests for a module before or alongside it.
- **Several sub-agents, one per component:** faster in theory, but the interfaces are tightly linked. Rejected for v1. You may use sub-agents for independent research spikes only.
- **One-shot "build everything":** fast, but untestable. Rejected.
- **Chosen:** autonomous phases with machine-checked exit gates, spikes for uncertain technical questions, human gates only where GitHub requires a person, and a clear cut line between MVP and launch.

---

## 5. Product definition

### 5.1 Who it's for

- **Primary:** teams on GitHub with a JavaScript or TypeScript repo, Jest tests, and CI that takes more than about 3 minutes. Especially teams where coding agents push many small changes.
- **v1 scope:** Jest only, a single package (not a monorepo with many test commands), GitHub-hosted runners, Linux. Anything outside scope runs a normal full run and says why.

### 5.2 How people use it

**Install, the one-line change:**

```yaml
# before
- run: npm test

# after
- uses: <owner>/ci-once@v1
  with:
    test-command: npm test # used for full runs and as the fail-safe
```

**Full example workflow** (this goes in the README):

```yaml
name: test
on:
  push:
    branches: [main]
  pull_request:
  merge_group:
  schedule:
    - cron: "17 3 * * *" # nightly audit
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - uses: <owner>/ci-once@v1
        with:
          test-command: npm test
          mode: ${{ github.event_name == 'schedule' && 'audit' || 'auto' }}
```

**Inputs** (`action.yml`):

| Input                 | Default    | Meaning                                                                                                                                                                                              |
| --------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test-command`        | `npm test` | Full test command, used for full runs and the fail-safe                                                                                                                                              |
| `jest-bin`            | `npx jest` | How to invoke Jest directly for selective runs                                                                                                                                                       |
| `mode`                | `auto`     | `auto` (select and reuse), `full` (run everything and record), `shadow` (run both and compare, never fail on a mismatch), or `audit` (full run, reporting any result selection would have got wrong) |
| `extra-global-inputs` | empty      | Extra glob patterns whose change forces a full run                                                                                                                                                   |
| `working-directory`   | `.`        | Where the project lives                                                                                                                                                                              |

**Outputs:** `test-files-run`, `test-files-reused`, `tests-run`, `tests-reused`, `estimated-minutes-saved`, `fell-back` (true or false), `reason`.

**Escape hatches:** a pull request labelled `ci-once:full`, a commit message containing `[ci full]`, or `mode: full`.

**What users see on each run** (the job summary):

```
CI ONCE ✅  12 of 60 test files run · 48 reused · 58 of 300 tests run
Time: 1m 02s  (full run estimate: 3m 10s · about 2m 08s saved)
Baseline: main @ a1b2c3d, recorded 2 hours ago
Why tests ran: src/feature2/cart.ts changed (12 files load it)
Proof: download the ci-once-proof artifact to check every reuse
```

**When it falls back:**

```
CI ONCE ran the full suite: no baseline found for this OS and Node version (first run).
```

### 5.3 The surfaces, by version

- **v1 (this build):** a GitHub Action, a public repo, a README, a landing page on GitHub Pages, and a Marketplace listing.
- **v1.1 (optional in Phase 11):** a CLI, `npx ci-once`, for local and agent use.
- **v2 (documented as the roadmap, not built):** a GitHub App, a hosted result store for cross-branch reuse between agent pull requests, an org dashboard, pytest support, and pricing as a share of minutes saved.

---

## 6. System design

### 6.1 Repository layout

```
ci-once/                       (public repo; the Action lives at the root)
  action.yml
  dist/index.js                (ncc bundle; committed, as JavaScript actions require)
  src/                         (Action entry: thin wiring only)
  packages/
    core/                      (pure logic: fingerprints, selection, merging, reports)
    jest-recorder/             (Jest setup file, test environment and reporter for recording)
  demo/orange/                 (the demo app)
  e2e/                         (scripts that drive the sandbox repo through gh)
  fixtures/                    (small repos for unit and integration tests)
  site/                        (landing page, deployed to GitHub Pages)
  docs/  DECISIONS.md  HOW-IT-WORKS.md  SECURITY.md  LIMITATIONS.md
  README.md  LICENSE (MIT)  CHANGELOG.md  PROGRESS.md
```

### 6.2 The run, step by step

```
1. Read inputs and the event (push, pull_request, merge_group, schedule).
   Decide the mode (labels and commit message can force full).
2. Compute envKey = sha256(os, arch, node version, jest version, matrix JSON, ci-once schema major).
3. Restore the newest baseline for envKey from the Actions cache.
4. If missing, or unreadable, or the schema is unknown → FULL run.
5. Global check: hash every global input. If any differ from the baseline → FULL run.
6. For each test file in the current tree (from `jest --listTests`):
     new → RUN
     tainted, flaky or not passed in the baseline → RUN
     fingerprint(now) ≠ fingerprint(baseline) → RUN
     otherwise → REUSE
7. Run the RUN set through a generated Jest config. In auto mode, record inputs only if this run is trusted.
8. Merge the results. Fail the job if any fresh test failed.
9. Write the summary, report.json, proof.json and outputs. Upload artifacts.
10. If trusted (a push to the default branch, all green, mode auto or full): build the new baseline
    (fresh records plus carried-forward reused records) and save it under key ci-once-<envKey>-<sha>.
Any exception anywhere → run test-command in full, report fell-back=true and the reason,
and pass or fail based on that run.
```

### 6.3 What counts as an input to a test file

- The test file itself.
- **Every module file loaded** while that test file ran, under the project root, excluding `node_modules`. Dependencies are covered by the lockfile hash.
- **Every non-module file read** through `fs` during the test (fixtures, JSON, templates, `.env.test`), under the project root.
- The test file's **snapshot files** (`__snapshots__/<name>.snap`).
- **Recorded environment keys:** names and values of `process.env` keys the test read. Wrap `process.env` in a recording proxy.

**Taint rules** (a tainted file is never reused):

- it spawned a child process (`child_process.*`, worker threads);
- it opened a network connection (`net`, `http`, `https`, `fetch`, `undici`), except to `localhost` if a documented decision says so;
- it read a file outside the project root, other than `node_modules` and the Node install;
- the recorder couldn't attach, for any reason.

### 6.4 Global inputs (any change forces a full run)

`package.json`, the lockfile (`package-lock.json`, `pnpm-lock.yaml` or `yarn.lock`), every Jest config file, every file referenced by the Jest config (`setupFiles`, `setupFilesAfterEach`, `globalSetup`, `globalTeardown`, `testEnvironment`, `moduleNameMapper` targets, `transform` modules inside the repo), `tsconfig*.json`, `babel.config.*` and `.babelrc*`, `.nvmrc` and `.node-version`, `patches/**`, `.github/workflows/**`, `.env*` except recorded per-test reads, plus `extra-global-inputs`.

### 6.5 Data formats (validate with zod; JSON; gzip in the cache)

**baseline.json:**

```json
{
  "schemaVersion": 1,
  "repo": "owner/name",
  "commit": "sha",
  "createdAt": "ISO",
  "envKey": "sha256",
  "env": { "os": "linux", "arch": "x64", "node": "20.x", "jest": "29.x", "matrix": {} },
  "globalInputs": { "package-lock.json": "sha256" },
  "testFiles": {
    "src/feature2/cart.test.ts": {
      "status": "passed",
      "durationMs": 4120,
      "tests": [{ "name": "adds item", "status": "passed", "durationMs": 40 }],
      "inputs": { "src/feature2/cart.ts": "sha256", "src/shared/money.ts": "sha256" },
      "envKeys": { "TZ": "UTC" },
      "tainted": null,
      "flaky": false,
      "fingerprint": "sha256",
      "recordedAt": "sha-of-run"
    }
  }
}
```

**proof.json:** for each reused file, its path, the baseline commit, the fingerprint and the number of inputs compared. For each run file, the reason: `new`, `changed: <paths>`, `tainted: <why>`, `flaky`, `not-passed` or `global: <path>`.

**report.json:** counts, timings, estimated minutes saved, mode, fell-back status and reason.

### 6.6 Fingerprints

```
fileHash(path) = sha256(contents). Use Git blob IDs from `git ls-files -s` for tracked
                 files when cheaper, but never mix the two schemes within one baseline.
fingerprint(test) = sha256( canonicalJSON({ test file hash, sorted inputs map,
                     sorted envKeys, envKey }) )
```

Cache file hashes for the run, because many tests share inputs.

### 6.7 Running only the selected files

Generate `.ci-once/jest.selected.config.cjs`, which spreads the user's Jest config and restricts `testMatch` or `testRegex` to the exact selected paths, escaped. SPIKE: confirm the cleanest documented way in the current Jest version. Use `--ci --json --outputFile=.ci-once/results.json`. Never pass hundreds of paths as command-line arguments.

### 6.8 Recording (trusted full runs)

SPIKE R1 (Phase 2) answers: what's the most reliable way to get the exact set of module files each test file loaded, under Jest with ts-jest or Babel transforms? Candidates, in order:

1. A custom Jest `testEnvironment` (extending node) plus a recorder hooked into Jest's module loading, if a supported hook exists.
2. V8 coverage per test file (`NODE_V8_COVERAGE`, one process per file), treating every script that appears as loaded.
3. Jest's own coverage with the v8 provider and `collectCoverageFrom` set to all source, treating any file with coverage entries as loaded.

**Decision rule:** pick the first candidate that records 100% of the loaded files in the fixture suite (section 7, F1–F6), including dynamic `import()`, `require` by variable, re-exports and side-effect-only imports, with overhead below 3× a normal run. If none passes, use the most complete one and widen: also add every file imported, by static analysis, by any recorded file.

Non-module reads: patch `fs`, `fs/promises` and `fs.readFileSync` family in a setup file, attributing each read to the current test file. Detect taint by patching `child_process`, `worker_threads`, `net`, `http`, `https` and `globalThis.fetch`, recording only, never blocking.

**Flaky detection:** in trusted full runs, retry each failed test file once. If it passes on retry, mark it flaky and don't reuse it until a later baseline shows three consecutive clean passes on the same fingerprint.

### 6.9 Trust and security

- Baselines are **written only** on `push` to the default branch, in `auto` or `full` mode, with all tests green.
- Pull requests, including forks, `merge_group` and scheduled runs **read only**.
- Never run code from the pull request with elevated tokens. Never use `pull_request_target`.
- Recommend least-privilege workflow `permissions:` in the README. Check the docs for what the cache needs.
- `SECURITY.md` explains the threat model: cache poisoning is prevented by the trust boundary, and a forged baseline can only claim passes for inputs identical to a trusted commit's.

### 6.10 Failure policy

Every unexpected error, timeout, schema mismatch or corrupt baseline leads to a full run with the user's `test-command`, `fell-back=true` and the reason in the summary. CI ONCE must never be the reason a correct change fails, or a broken change passes.

---

## 7. Test strategy for CI ONCE itself

- **Unit tests (vitest):** every function in `core`. 100% of the selection rules must have tests.
- **Fixture repos** in `fixtures/`, each a tiny Jest project with a script that applies a change and an expected selection:
  - F1: a plain static import chain, three levels deep.
  - F2: dynamic `import()` and `require(variable)`.
  - F3: a test reading a JSON fixture through `fs`.
  - F4: snapshot tests (change the snapshot file, expect a run).
  - F5: a test reading `process.env.FEATURE_FLAG`.
  - F6: a test that spawns a child process and one that calls `fetch` (expect tainted).
  - F7: a shared helper used by two features (expect widening).
  - F8: deleting a source file and renaming a test file.
  - F9: changing a global input (expect a full run).
  - F10: a corrupt baseline and an unknown schema version (expect a fall-back).
- **Integration test:** run the whole Action locally against fixture repos, with the cache stubbed by a local folder adapter behind the same interface.
- **End-to-end test** on GitHub (Phase 7): scripted commits to the sandbox repo, with results read back through `gh run view --json`.
- **Mutation audit** (Phase 8): the real proof of safety.

---

## 8. Phases

Phases 0–8 are the **hackathon MVP**. Phases 9–11 are the **public launch**. If time runs out, finish Phase 8 before anything else. A safe product with proof beats a launched product without it.

### Phase 0: setup

Build the repo layout in 6.1, TypeScript strict, ESM, vitest, lint and format scripts, `PROGRESS.md`, `docs/DECISIONS.md`, MIT `LICENSE` and an `npm run check` script that runs typecheck, lint and unit tests.

**Exit:** `npm run check` passes on the empty skeleton, and the first commit is made.

### Phase 1: the Orange demo app

`demo/orange`: TypeScript and Jest (ts-jest). `src/feature1` (orders), `src/feature2` (cart), `src/feature3` (profile) and `src/shared` (money formatting and a validation helper used by **both** Features 1 and 2). About 60 test files and about 300 tests. Each test file takes about 2–4 seconds through a realistic setup cost (in-memory data seeding), so a full run takes 2.5–3.5 minutes. Include one snapshot test, one JSON fixture read, one env-var read and one deliberately network-calling test that's skipped unless an env var is set.

**Exit:** `npm test` passes, takes 2.5–3.5 minutes, and the layout and the shared-helper usage are as described. Record the timing in `PROGRESS.md`.

### Phase 2: SPIKE R1 and the recorder

Run SPIKE R1 (6.8) against fixtures F1–F6 and record the decision. Implement `packages/jest-recorder`: loaded-module capture, `fs` reads, snapshot attribution, env-key recording and taint detection. Output: one record per test file.

**Exit:** on fixtures F1–F6, the recorded input sets match the expected sets exactly (write the expected sets by hand in each fixture). Overhead is measured and recorded. Taint flags are correct for F6.

### Phase 3: core (fingerprints, global inputs, selection, merging, reports)

Implement 6.3–6.6 and 6.5 with zod schemas, with unit tests first.

**Exit:** all unit tests pass, and fixtures F1–F10 produce exactly their expected selections.

### Phase 4: selective runner and merger

Implement the generated-config runner (6.7), result parsing from Jest JSON, merging with reused records, exit codes, the summary markdown and the proof and report files.

**Exit:** on Orange, locally with the folder cache adapter:

- a Feature 2-only change runs only Feature 2's files;
- a shared-helper change runs Features 1 and 2;
- a README change runs zero test files and reuses everything;
- a lockfile change runs everything.

Paste the four summaries into `PROGRESS.md` with timings.

### Phase 5: the GitHub Action

`action.yml` with the inputs and outputs in 5.2. `src/` wiring: event handling, labels and commit-message overrides, envKey, cache restore and save (`@actions/cache`), artifacts (`@actions/artifact`), debug logging, and the failure policy (6.10). Bundle with ncc into `dist/`. Add a repo CI workflow that checks `dist/` is up to date.

**Exit:** a local integration test runs the bundled `dist/index.js` against Orange with a simulated GitHub environment and passes all four Phase 4 scenarios, plus the fail-safe scenario (corrupt baseline).

### Phase 6: GitHub repos (human gates G1 and G2)

Stop for G1 and G2. Then create the public `ci-once` repo and push. Create the private `ci-once-sandbox` repo containing a copy of Orange and a workflow using `uses: <owner>/ci-once@main`.

**Exit:** both repos exist, and the sandbox workflow's first run on main completes a full recording run and saves a baseline. Confirm in the job summary.

### Phase 7: end-to-end on GitHub

`e2e/orange-day.ts` drives the sandbox through the **Orange day**, as pull requests merged in order:

1. Shubh adds Feature 1 changes.
2. Nisarg changes Feature 2.
3. Anjai changes Feature 3.
4. Nisarg refines Feature 2.
5. Nisarg refines Feature 2 again.
6. Nisarg's last refinement touches the shared helper.

Also run: a README-only pull request, a lockfile pull request and a pull request with the `ci-once:full` label. Collect every run's outputs and duration with `gh`.

**Exit:** every pull request's selection matches expectations, and `PROGRESS.md` has a table of runs: files run and reused, duration, and full-run estimate.

### Phase 8: proof of safety (the mutation audit)

`e2e/mutation-audit.ts`: generate at least **50 breaking mutations** across Orange, applied one at a time on a branch:

- flip a comparison in a feature file;
- change a return value in a shared helper;
- corrupt the JSON fixture;
- change a snapshot-affecting string;
- change the env-var default;
- delete an exported function used by another feature.

For each mutation: run CI ONCE in `shadow` mode (selection plus full run). A **miss** is any test that fails in the full run but would have been reused by selection.

Also run 30 harmless changes and measure the share of test files reused.

**Exit:** **0 misses across all mutations.** Any miss is a bug. Fix the recorder or selector, then rerun the whole audit. Record the final table: mutations, failing tests caught, misses (0), and average reuse on harmless changes. **This table is the headline of the README and the pitch.**

**MVP cut line:** if the hackathon ends here, the product is demo-ready.

### Phase 9: real-world validation

Pick a real, MIT- or Apache-licensed TypeScript project that uses Jest, with a full test run of 2–10 minutes and an active commit history. Record your choice and reasons in `DECISIONS.md`. Fork it into the user's account (the G2 approval covers it). Replay its last 30 merged commits through CI ONCE in `shadow` mode.

**Exit:** 0 misses, the reuse share and time saved are recorded, and any incompatibility is written up in `docs/LIMITATIONS.md` honestly.

### Phase 10: public launch (human gates G3, G4 and optionally G5)

- **README:** the promise, a 30-second explanation with a diagram, the install snippet, a full workflow example, the inputs and outputs table, the job summary screenshot, the safety audit table, real-world results, how it works (link to `docs/HOW-IT-WORKS.md`), limitations, security, FAQ and roadmap.
- **docs/HOW-IT-WORKS.md:** inputs, fingerprints, trust boundary and failure policy, written for skeptical engineers.
- **site/:** a single-page landing site with the headline, the before-and-after numbers from Phase 7, the audit table from Phase 8, the install snippet and the GitHub link. Deploy with GitHub Pages through a workflow.
- **Release:** `CHANGELOG.md`, tag `v1.0.0`, move the floating `v1` tag, and make a GitHub release with notes. Check the current docs for how Marketplace actions must be laid out (action at the repo root, `branding` in `action.yml`, unique name).
- **Stop at G3** before making anything public or tagging. **Stop at G4** and give the user step-by-step Marketplace instructions.

**Exit:** the repo is public, `uses: <owner>/ci-once@v1` works from a brand-new test repo (verify it), Pages is live, and the release is published.

### Phase 11 (optional): CLI and the launch kit

- `npx ci-once`, using the same core, for local and agent use. Publish only after G5.
- `docs/LAUNCH.md`: a 90-second demo script, three X posts with real numbers, a YC-style one-paragraph pitch, and the v2 roadmap (GitHub App, hosted cross-branch store, pytest, pricing as a share of minutes saved).

---

## 9. Definition of done (the whole build)

- [ ] `npm run check` passes, and `dist/` is up to date
- [ ] Fixtures F1–F10 produce the exact expected selections
- [ ] Orange day end-to-end on GitHub matches expectations
- [ ] Mutation audit: ≥50 mutations, **0 misses**
- [ ] Real-world replay: 30 commits, 0 misses
- [ ] Fail-safe proven: a corrupt baseline leads to a full run, and the job result is correct
- [ ] Public repo, `v1.0.0` release, `v1` tag, working install from a fresh repo
- [ ] README, HOW-IT-WORKS, LIMITATIONS, SECURITY and landing page are live
- [ ] `PROGRESS.md` holds every measured number used anywhere

## 10. Final report to the user

When done (or at the MVP cut line), give the user a short plain-language report:

- what was built, and where (links);
- the three headline numbers: time saved on the Orange day, the mutation audit result and real-world reuse;
- anything left open, from `BLOCKERS.md` and `LIMITATIONS.md`;
- the exact next human steps, if any gates remain.

---

## 11. Start now

Begin with Phase 0. Work through the phases in order, and stop only at the human gates.

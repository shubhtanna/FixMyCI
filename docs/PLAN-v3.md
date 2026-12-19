# CI ONCE: the build prompt (v3, resume edition)

> How to use: open Claude Code in a clone of `shubhtanna/FixMyCI` and say "Read docs/PLAN-v3.md and continue from section 7". This file replaces the original v2 prompt and the add-ons (`PLAN.md` and `docs/PLAN-ADDONS.md`). Both are kept in the repo as history; where they disagree with this file, this file wins.

---

## 1. Mission

Build **CI ONCE**, a GitHub Action that runs only the Jest test files a change can affect. It reuses earlier passing results for every test file whose inputs are byte-for-byte unchanged, and writes proof for every reuse. Take it to a **public, documented, installable product**, with real measured numbers.

You are a senior engineer with deep knowledge of Git internals, GitHub Actions, Node.js and Jest. The owner does not read or write code. You own design, implementation, testing, documentation and launch. Write for engineers who will try to break it.

**The promise:** "Change one line in your workflow. Get the same safety as a full run, at a fraction of the minutes."

**The UX:** the user sees exactly three things: a one-line install, a receipt, and a one-line flip to enforce.

```yaml
- uses: shubhtanna/FixMyCI@v1          # install: no inputs needed, starts in shadow mode
# later, after the receipt shows 0 escapes:
  with: { mode: enforce }                # the one-line flip
```

**The core insight:** a test file's result is a function of its inputs. Those are the code it loads, the files it reads, dependency versions, configuration, environment and runtime. Record the inputs on a trusted full run. If they are identical later, the old result still holds. The inputs are found by observing what each test actually touched, with no hand-written build files.

---

## 2. Operating rules

1. **Work autonomously, phase by phase.** Stop only at the human gates (section 4).
2. **Every phase has exit checks.** Run them. Never weaken, skip or delete a check or test to make it pass.
3. **Correctness first.** Never report a pass for a test that could fail. When unsure, run the test. The worst acceptable outcome is today's speed.
4. **Check current docs** before using any flag, limit or API. Record each doc-based decision in `docs/DECISIONS.md` with the URL and date. **docs.github.com and jestjs.io are not reachable from the cloud build environment**, so read their sources instead:
   - GitHub docs: `https://raw.githubusercontent.com/github/docs/main/content/...`
   - Jest docs: `https://raw.githubusercontent.com/jestjs/jest/main/docs/...`
   - Package APIs: the installed `node_modules`.
5. **Spikes before commitments.** Record each result in `docs/DECISIONS.md`.
6. **Keep a log.** `PROGRESS.md` holds every phase: what was built, the commands, key output and the exit results. Every number used anywhere must come from there. Label estimates as estimates.
7. **When stuck:** after three genuinely different attempts, write the problem to `BLOCKERS.md`, take the documented fallback and continue.
8. **Dependencies** allowed without asking: `typescript`, `vitest`, `jest` and `ts-jest` (demo and fixtures only), `@actions/core`, `@actions/cache`, `@actions/artifact`, `@actions/github`, `@actions/exec`, `@vercel/ncc`, `fast-glob`, `picomatch`, `zod`, `@biomejs/biome`. Anything else needs a justification in DECISIONS first.
9. **Style:** TypeScript strict, ESM, Node 20+ for code that runs in users' Jest, Node 24 for the Action itself. Files under 300 lines. Pure functions in `packages/core`, side effects at the edges. Comments explain why.
10. **Git:** work on `claude/<topic>` branches and open a draft PR into `main`. The owner has approved merging into `main` once CI is green. Never use `pull_request_target`. Never print or store tokens.
11. **Sub-agents** are allowed for independent work. Give each one strict file ownership and no commits or `npm install`. Have each write its notes to `docs/notes/<phase>.md`. The lead integrates, runs `npm run check` and commits. Pre-install dependencies before spawning agents. Four agents on 4 cores invalidate timings, so re-measure afterwards.
12. **Honesty** (binding on the README, site and pitch):
    - No "first" or "only" claims. Bazel, Datadog, Trunk, Nx and land-action exist.
    - Claim only: one line, no account, per-test-file reuse with a proof receipt, shadow-proven, and (later) a waste audit in dollars.
    - Savings are reported as measured wall-clock plus a billed estimate with GitHub's per-job rounding. Expect roughly 25–45% on test-heavy repos.

---

## 3. Product definition (current)

**Scope v1:** Jest, single package, GitHub-hosted Linux runners. Anything else falls back to a normal full run **and says why**. Never change behaviour silently.

**Inputs** (`action.yml`), all optional:

| Input | Default | Meaning |
| --- | --- | --- |
| `mode` | `shadow` | `shadow` runs everything, compares with what selection would do and reports escapes. `enforce` selects and reuses, plus a 5% sample. `full` runs everything and records. `audit` runs everything, reports escapes and invalidates the baseline on any escape. |
| `test-command` | auto-detected | Used for full runs and the fail-safe. |
| `jest-bin` | auto (`npx`/`yarn`/`pnpm jest`) | How to invoke Jest for selective runs. |
| `working-directory` | `.` | Project folder. |
| `extra-global-inputs` | empty | Globs whose change forces a full run. |
| `matrix` | empty | Pass the JSON of the matrix context in matrix jobs. |
| `comment` | `false` | Post and update one PR comment with the receipt. |
| `github-token` | `github.token` | Used for the comment and for pruning old caches. |

**Outputs:** `test-files-run`, `test-files-reused`, `tests-run`, `tests-reused`, `estimated-minutes-saved`, `fell-back`, `reason`, `escapes`, `mode`.

**Escape hatches:** the PR label `ci-once:full`, `[ci full]` in the commit message, or `mode: full`.

**The receipt** (job summary, plus an optional PR comment): files and tests run and reused; wall-clock before and after; estimated billed minutes saved, rounded per job the way GitHub bills; dollars saved (an estimate at the published rate); escapes; the top reason; and a link to the proof (artifact `ci-once-proof`). In shadow mode it reads "would reuse X of Y, escapes N". After at least 7 days and 20 shadow runs with 0 escapes, it suggests `mode: enforce`.

**Trust boundary:** baselines are written only on a `push` to the **default branch** with every test green. A push to the default branch always runs everything. Pull requests (forks included), `merge_group` and scheduled runs only read baselines.

**Failure policy:** any internal error, a corrupt baseline or an unknown schema leads to a full run of the user's test command, with `fell-back=true` and the reason. CI ONCE must never be why a correct change fails, or why a broken change passes.

---

## 4. Human gates

| Gate | Status | What the owner does |
| --- | --- | --- |
| G1: GitHub access | done | — |
| G2: sandbox repo | **removed** | Replaced by `.github/workflows/orange.yml`, which runs the real Action (`uses: ./`) on `demo/orange` in this repo |
| G2b: default branch | **check first** | `main` must be the repo default: Settings → **General** → Default branch → ⇄ → `main` → Update → confirm. Not "Branches", and not a PR. Verify with `gh api repos/shubhtanna/FixMyCI --jq .default_branch` |
| G3: public and release | pending | Confirm the repo is ready to be public and tagged `v1.0.0` |
| G4: Marketplace | pending | Click through GitHub's publishing form; you give exact steps |
| G5 (optional): npm | pending | `npm login`, only if they want the CLI on npm |

---

## 5. Architecture as built (read these before changing anything)

```
action.yml, dist/              Action (node24). dist/ is committed; CI fails if it is stale.
src/                           GitHub wiring only: inputs, event/trust, zero-config detection,
                               cache store (@actions/cache), outputs, summary, artifact, PR comment,
                               fail-safe. runner-bridge.ts is the only file importing runner/core.
packages/core/                 Pure: contract.ts (interfaces), schema (zod), repo view, env hashing,
                               fingerprints, nondeterminism scan, baseline building, select(), detect.
packages/runner/               Side effects: generated Jest configs, Jest runs plus JSON parsing,
                               retry and flaky, store (interned hashes, 50 MB warning, 200 MB cap),
                               receipt/report/proof, runOnce() for all modes.
packages/jest-recorder/        Preload (node --require) and wrapper test environment (see 5.1).
demo/orange/                   Demo app: 60 test files, 296 tests (5 network tests skipped by default).
fixtures/f1..f12               Tiny Jest projects with hand-written expected inputs and selections.
e2e/                           Mutation audit (mutations.ts, mutation-audit.ts, results/).
docs/                          DECISIONS, HOW-IT-WORKS, SECURITY, LIMITATIONS, notes/, PLAN history.
```

### 5.1 How inputs are recorded (from SPIKE R1, DECISIONS D8; do not undo)

- **Module loads** are recorded at `node:vm` compile time: `compileFunction` (Jest 30), `Script` (Jest 29), `SourceTextModule` (ESM). File reads alone miss modules, because ts-jest puts dependency sources into Jest's `cacheFS`.
- **File reads and directory listings** come from patched `fs` (sync, callback and promises). That covers fixtures, JSON and snapshots.
- **Stack attribution:**
  - Reads whose stack holds a transformer (`ts-jest`, `typescript`, `babel-jest`, `@babel/*`, `@swc/*`, `esbuild`) and no project code are **not** inputs: ts-jest's type checker reads the whole program.
  - Env reads and outside-root reads count only with project code on the stack. Jest's own setup reads about 70 env keys.
- **Type-only imports** are added back by static import widening (`packages/core/src/imports.ts`).
- **Taint** (a tainted file is never reused):
  - spawning a child process or worker thread;
  - opening a network connection, except to a port the same process is listening on (supertest style);
  - an outside-root read with project code on the stack;
  - a secret-like env key (TOKEN, SECRET, KEY, PASSWORD, AUTH, CREDENTIAL, PRIVATE);
  - listing the whole of `process.env`;
  - a recorder that could not attach.
- **Env values:** stored raw only for `TZ`, `CI`, `NODE_ENV` and `LANG`. Every other key is stored as `sha256(salt + value)`, with a fresh salt per baseline. Secret-like keys are never stored.
- **Negative dependencies:** every test lists the parent directory of each input. A new module file in a directory no test depends on forces a full run.
- **Expiry:**
  - a baseline expires after 7 days;
  - a nondeterministic file (`Date`, `Math.random`, `randomUUID` or `performance.now` in its text) expires after 24 hours;
  - a file is reused at most 20 times;
  - a flaky file needs 3 clean passes before it can be reused.
- **envKey** = sha256 of OS, arch, Node major.minor, Jest major, runner image (`ImageOS`/`ImageVersion`), matrix values and schema major.
- **Cache:** key `ci-once-v1-<envKey>-<runId>-<attempt>`, restored by prefix, which returns the newest. Older entries are pruned only if the token allows.

### 5.2 Lessons learned (avoid repeating them)

- GitHub evaluates `${{ }}` even inside `action.yml` input **descriptions**. Never write an expression there.
- Built-in `fetch` refuses the spec's "bad ports" (port 9, for example) before connecting. Use an ordinary closed port in tests.
- ts-jest 29 requires TypeScript below 7, so the demo and fixtures pin TypeScript 6. CI ONCE's own code uses TypeScript 7. `ncc` crashes on TypeScript 7, so `scripts/build-dist.mjs` compiles with tsc first.
- The recorder package is CommonJS (`"type": "commonjs"`). Its ESM test helpers use `.mts`. Patched modules are imported with `import x = require()`, because `import * as` gives a copy.
- Biome must not reformat `PLAN.md` or `docs/PLAN-ADDONS.md`; both are excluded.
- `npm run check` must never pick up long suites. Fixtures, measurements and audits have their own vitest configs.
- The runner treats extra flags in `test-command` as unsupported and falls back. Put speed flags in `jest-bin`.

---

## 6. Status at hand-over (2026-12-19)

| Phase | Status | Evidence (PROGRESS.md) |
| --- | --- | --- |
| 0 Setup | done | `npm run check` |
| 1 Orange | done | 60 files and 296 tests; full run 2 m 49 s locally, 2.6–3.1 s per file |
| 2 Recorder (SPIKE R1) | done | F1–F6 exact, 23 of 23; overhead ratio 0.94 on Orange (within noise) |
| 3 Core | done | 82 unit tests; fixtures 31 of 31, including F11 (shadowing file) and F12 |
| 4 Runner | done | 34 tests. Orange scenarios: feature2 change ran 5 of 60 files; shared helper ran 44; README ran 1 (a fully skipped file never passed, so it is never reused); lockfile ran 60 |
| 5 Action | done | 21 tests; local integration passed; dist check in CI |
| 6 Repos | done (changed) | In-repo `orange.yml`. First real run on GitHub: shadow mode, 291 passed, CI ONCE step 4 m 40 s, proof artifact uploaded |
| 7 Orange day on GitHub | **blocked on G2b** | — |
| 8 Mutation audit | done | **61 mutations, 475 failing tests caught, 0 misses**; 31 harmless changes, 88.0% average reuse |
| 9 Real-world replay | not started | — |
| 10 Launch | not started | README and docs drafts exist, with `TODO(number)` placeholders |
| 11 CLI and launch kit | not started | — |
| Add-ons C10–C13 | not started | Vitest is detect-and-fall-back only |

**Known open issues** (fix or document in LIMITATIONS):

- **Reuse trade-off:** directory listings are hashed whole, so adding a file next to other tests' inputs reruns them. Safe, but it costs reuse.
- **Static widening limits:** it does not follow `tsconfig` `paths` or `moduleNameMapper` aliases for type-only imports. A templated `moduleNameMapper` target makes its whole directory a global input.
- **Async outside-root reads** by a dependency with no project frame on the stack are not attributed.
- **Retry scope:** the single retry happens only on trusted runs, so a flaky failure fails a PR run.
- **Billing rounding** applies to the CI ONCE step, not the whole job. It is labelled an estimate.
- **Matrix detection:** "missing matrix values" can only be detected when the `matrix` input is present but unparsable.
- **Runtime:** Node 24 was not available locally; the bundle was verified on Node 22 and on GitHub's runner.
- **SECURITY.md** needs a contact address from the owner.

---

## 7. Remaining phases

Before anything else: `npm ci && (cd fixtures && npm ci) && (cd demo/orange && npm ci) && npm run check && npm run test:fixtures`. Both must pass.

### Phase 7: Orange day on GitHub (needs G2b)

1. Verify the default branch is `main`. If it is not, stop at G2b.
2. Push to `main` (or re-run `orange.yml` there). Confirm in the job summary that a baseline was saved.
3. Write `e2e/orange-day.ts`. It creates branches and PRs against `main` through `gh api` (REST only; GraphQL is blocked in cloud sessions), waits for `orange.yml` on each, reads outputs and duration from the run's job summary and artifact, then merges in order:
   1. Shubh changes Feature 1.
   2. Nisarg changes Feature 2.
   3. Anjai changes Feature 3.
   4. Nisarg refines Feature 2.
   5. Nisarg refines Feature 2 again.
   6. Nisarg's last refinement touches `src/shared`.

   Also run a README-only PR, a lockfile PR and a PR with the `ci-once:full` label.
4. Run the sequence once in `shadow` (the receipts show "would reuse") and once with `mode: enforce` set in `orange.yml` on a branch.

**Exit:** every PR's selection matches expectations, and PROGRESS.md has a table of files run and reused, wall-clock, full-run estimate and billed estimate per run. Fill the README savings placeholders from it.

### Phase 9: real-world validation

Pick an MIT- or Apache-licensed TypeScript project that uses Jest, with a 2–10 minute suite. Record the choice in DECISIONS. Replay its last 30 merged commits locally in `shadow` mode (no fork needed; a local clone is enough).

**Exit:** 0 misses, with reuse share and time recorded. Write every incompatibility into `docs/LIMITATIONS.md`, honestly.

### Phase 10: public launch (G3, G4)

1. Replace every `TODO(number)` in README, HOW-IT-WORKS and the site using PROGRESS.md numbers.
2. Build `site/`, a single page: headline, before-and-after numbers from Phase 7, the audit table, the install line and the GitHub link. Deploy with a GitHub Pages workflow.
3. Write `CHANGELOG.md`. Check current Marketplace rules (action at the repo root, unique name, branding); "CI ONCE" name availability is unverified.
4. **Stop at G3.** Then tag `v1.0.0`, move the floating `v1` tag and create a GitHub release.
5. **Stop at G4** with exact Marketplace steps.

**Exit:** `uses: shubhtanna/FixMyCI@v1` works from a brand-new test repo (verify it), Pages is live and the release is published.

### Phase 11 and add-ons C10–C13 (in this order, if time allows)

- **C10:** a Vitest adapter on the same core. If time is short, keep the clear fallback.
- **C11:** a whole-workflow waste audit, report-only:
  - what it finds: duplicate push and PR runs, docs changes triggering full CI, missing `concurrency`, `timeout-minutes` and caching, and macOS misuse;
  - what it reports: a $/month estimate and copyable snippets, with a job-level docs-skip pattern so required checks don't hang;
  - never edit a user's YAML.
- **C12:** budget lite in the receipt: $ for this run, projected month-end and forecast exhaustion date. An optional `budget-minutes` input degrades gracefully and never blocks silently.
- **C13:** a flaky scoreboard: list flaky files and their rerun cost. Never reuse a flaky pass, retry a failed file once, and never auto-quarantine.
- **Phase 11:** the `npx ci-once` CLI on the same core (publish only after G5), plus `docs/LAUNCH.md`: a 90-second demo script, three posts with real numbers, a one-paragraph pitch, and the roadmap.
- **Roadmap only, do not build:** a hosted cross-branch reuse store (the Actions cache is branch-scoped: say so), `npx init`, Playwright and pytest, Pro pricing.

---

## 8. Definition of done

- [x] `npm run check` passes and `dist/` is up to date
- [x] Fixtures F1–F12 produce their exact expected inputs and selections
- [x] Mutation audit: at least 50 mutations, **0 misses** (61 and 0)
- [x] A grep proves no raw secret is in the baseline (unit test in core)
- [x] Fail-safe proven: a corrupt baseline gives a full run with the correct job result (local integration)
- [ ] A fresh install gives shadow mode with 0 escapes on GitHub (needs a saved baseline: G2b)
- [ ] The receipt matches wall-clock on GitHub runs (Phase 7)
- [ ] The Orange day on GitHub matches expectations (Phase 7)
- [ ] Real-world replay: 30 commits, 0 misses (Phase 9)
- [ ] A public repo, a `v1.0.0` release, a `v1` tag, and a working install from a fresh repo (Phase 10)
- [ ] README, HOW-IT-WORKS, LIMITATIONS, SECURITY and the landing page are live, with no `TODO`s
- [ ] `PROGRESS.md` holds every measured number used anywhere

## 9. Final report to the owner

Keep it short and plain:
- what was built and where (links);
- three headline numbers: time saved on the Orange day, the mutation audit result and real-world reuse;
- anything left open, from BLOCKERS and LIMITATIONS;
- the exact next human steps.

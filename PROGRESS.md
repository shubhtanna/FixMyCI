# Progress

Every number used in the README, site or pitch must come from a run logged here.

## Phase 0: setup (2026-12-19)

**Built**

- Repo layout from PLAN.md §6.1: `src/`, `packages/core`, `packages/jest-recorder`, `demo/orange`, `e2e`, `fixtures`, `site`, `docs`.
- TypeScript strict (plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`), ESM, vitest, Biome lint and format, MIT `LICENSE`, `docs/DECISIONS.md` and a CI workflow that runs `npm run check`.

**Commands**

```
npm i -D typescript@7 vitest@5 @biomejs/biome@2 @types/node@22
npm run check
```

**Exit check:** `npm run check` passes (typecheck, lint, format check, 1 test file, 1 test).

**Open issues**

- GitHub won't let this session change repo settings. `claude/init-claude-md` became the default branch when the repo was empty, so the owner must switch the default to `main` in Settings, under Branches.
- docs.github.com is unreachable from the build environment. GitHub docs are read from the source files in the `github/docs` repo instead (see D3).

## Phase 1: the Orange demo app (2026-12-19)

**Built:** `demo/orange`, a TypeScript shop app tested with Jest 30.5.2, ts-jest 29.4.15 and TypeScript 6.0.3.

| Area                                                               | Test files | Tests                        |
| ------------------------------------------------------------------ | ---------- | ---------------------------- |
| `src/shared` (money, validate: used by feature1 and feature2 only) | 6          | 30                           |
| `src/feature1` (orders)                                            | 22         | 106                          |
| `src/feature2` (cart)                                              | 20         | 100                          |
| `src/feature3` (profile)                                           | 12         | 60 (5 skipped: live network) |
| **Total**                                                          | **60**     | **296** (291 run, 5 skipped) |

The hard-to-track inputs: one snapshot (`feature1/invoice.snapshot.test.ts`), one JSON fixture read through `fs` (`feature1/tax.rates.test.ts` reads `__fixtures__/tax-rates.json`), one env var (`feature2/limits.ts` reads `CART_MAX_ITEMS`), and one network test (`feature3/geo.network.test.ts`, which runs only with `ORANGE_NETWORK_TESTS=1`).

**Timing** (local container, 4 vCPUs, Node 22.23.5, `maxWorkers: 1`):

| Run                                              | Result                            | Wall-clock                                 |
| ------------------------------------------------ | --------------------------------- | ------------------------------------------ |
| `npm test` with `INTEGRITY_ROUNDS = 560`         | 291 passed, 5 skipped             | 139.8 s (too short; raised the setup work) |
| `npm test` with `INTEGRITY_ROUNDS = 700` (final) | 291 passed, 5 skipped, 1 snapshot | **168.7 s (2 m 49 s)**                     |
| `jest --json`, per-file duration (59 run files)  |                                   | min 2645 ms, median 2802 ms, max 3099 ms   |

**Exit check:** passes. `npm test` passes in 2 m 49 s, within the 2.5–3.5 minute target, with 2.6–3.1 s per file. The layout and shared-helper use match the plan. Timing on GitHub-hosted runners will be recorded in Phase 6.

**Also this phase:** the owner sent add-ons, saved in `docs/PLAN-ADDONS.md` (D7).

## Phase 2: SPIKE R1 and the recorder (2026-12-19)

**Built:** `packages/jest-recorder`, made of a preload (`node --require`), a wrapper test environment, and pure classifiers with unit tests. Also `packages/core/src/imports.ts` (static import widening, 9 unit tests) and fixtures F1–F6, each with a hand-written `expected.json`. The decision and evidence are in DECISIONS D8.

**Commands**

```
npm run test:fixtures      # builds the recorder, runs F1–F6 through it, compares with expected.json
npm run measure:overhead   # full Orange suite, plain and recorded
```

**Exit checks**

- F1–F6 recorded input sets plus widening equal the expected sets exactly: **23 of 23 checks pass**. Covered: static chain, re-export, side-effect import, type-only import (via widening), dynamic `import()`, `require(variable)`, `fs` sync and promise reads, `require` of JSON, a directory listing, a snapshot, env reads including a key the test set itself, and taint for a child process, a worker thread and an outbound connection, with no taint for a server the test owns.
- Taint flags are correct for F6, and for F5's `API_TOKEN` (secret-like key, add-on A2).
- Overhead on the full Orange suite (60 files): plain 178.8 s, recorded 168.3 s, ratio 0.94. That is within noise: the plain run overlapped a dependency install in the same container. Well under the plan's 3× limit; 0 files tainted.
- Orange spot checks: `tax.rates.test.ts` records `__fixtures__/tax-rates.json`; `limits.env.test.ts` records env key `CART_MAX_ITEMS`; `invoice.snapshot.test.ts` records its `.snap`; `profile.create.test.ts` does not load `src/shared/*`.

**Open:** these findings go in LIMITATIONS: an async outside-root read by a dependency with no project frame on the stack is not caught (D8 item 4), and the transformer allow-list must grow for other transformers.

## Phases 3–5: core, runner and Action (2026-12-19, built in parallel by sub-agents)

Built against the shared contract (`packages/core/src/contract.ts`). Each agent's notes are in `docs/notes/phase-{3-core,4-runner,5-action}.md`.

**Phase 3, core** (`packages/core`): zod schema, repo view, env-value hashing (A2), fingerprints, nondeterminism scan (A3), baseline building, selection (every rule), negative dependencies (A1, through per-test parent-directory listings plus repo-wide directory hashes), and `detectUnsupported` (A6).

- Unit tests: 82 pass, including F9 (a global input change forces a full run), F10 (a corrupt baseline or unknown schema throws, so the caller falls back) and exit check E (a known secret value never appears in the serialized baseline).
- Fixtures through the real recorder: 31 of 31 pass. F1–F6 (23) are unchanged; F7, F8, F11 and F12 (8) match their expected selections exactly. F11: adding `src/config.js` next to `config.ts` prevents reuse.

**Phase 4, runner** (`packages/runner`): the generated Jest configs (`testRegex` anchored to escaped absolute paths, `testMatch` removed, nothing on the command line), the Jest run and JSON parsing, one retry for failed files (flaky), the store (interned hashes, a warning above 50 MB, a refusal above 200 MB: A5), the receipt (B8), report and proof files, and `runOnce` with the shadow, enforce (plus a 5% sample), full and audit modes.

- 34 unit tests pass.
- The Orange exit scenarios ran on a temp copy with a local store and `--maxWorkers=4`, while other agents shared the CPU:

| Scenario                                | Files run | Reused | Note                                                                                                    |
| --------------------------------------- | --------- | ------ | ------------------------------------------------------------------------------------------------------- |
| Baseline (trusted, recorded)            | 60        | 0      |                                                                                                         |
| (a) feature2-only change (`coupons.ts`) | 5         | 55     | the 4 feature2 files that load it, plus `geo.network.test.ts`                                           |
| (b) shared helper (`validate.ts`)       | 44        | 16     | feature1, feature2 and the `validate.*` tests; feature3 and the money tests reused                      |
| (c) README change                       | 1         | 59     | `geo.network.test.ts`: all its tests are skipped, so it never passed and is never reused (conservative) |
| (d) lockfile change                     | 60        | 0      | reason "global: package-lock.json"                                                                      |

- (c) misses the literal "zero files" exit wording by one file, deliberately: a file whose tests were all skipped has no passing result to reuse.
- The savings figures in those receipts used a summed-duration estimate, which overstated the full run. The estimate was then fixed to scale by measured wall-clock; those figures are not used anywhere and will be re-measured.

**Phase 5, Action** (`action.yml`, `src/`, `dist/`): runs on `node24`, every input optional (B9), shadow mode by default (B7), a rolling cache key `ci-once-v1-<envKey>-<runId>-<attempt>` restored by prefix (A5), job summary, the `ci-once-proof` artifact, an optional PR comment, and a fail-safe full run on any internal error.

- `ci.yml` checks that `dist` is up to date.
- `orange.yml` runs the real Action on `demo/orange` on GitHub.
- 21 unit tests pass.
- Local integration (`npm run test:integration`): first push gave a full recorded run, "would reuse 0 of 60, escapes 0", and a baseline saved. A corrupt baseline then gave a full run with the correct job result. The runner now also reports `fell-back=true` for that case.

**After integration:** `npm run check` passes: typecheck, lint, format, and 172 unit tests with 1 skipped (the opt-in integration test).

## Phase 8: proof of safety, the mutation audit (2026-12-19)

**Built by a sub-agent:** `e2e/mutations.ts` (61 breaking mutations, 31 harmless changes) and `e2e/mutation-audit.ts`, run with `npm run audit:mutations`. Results are in `e2e/results/mutation-audit.{md,json}`.

**Method:**

- One trusted `full` baseline. Then each mutation is applied, one at a time, to a temp copy of `demo/orange`, and CI ONCE runs in `shadow` mode: the runner's real `runOnce` with a local folder store, which does selection plus the full run.
- A **miss** is a test that fails in the full run, inside a file that selection would have reused.
- The audit asserts three things: every mutation fails at least one test, every harmless change fails none, and there are 0 misses.
- Speed settings, which change timing only: `ORANGE_INTEGRITY_ROUNDS=20` and `--maxWorkers=4`.

**Result** (run on 2026-12-19, 10:26–10:37 UTC, Node 22.23.5):

| Measure                                                | Result                                                     |
| ------------------------------------------------------ | ---------------------------------------------------------- |
| Breaking mutations (each fails at least one test)      | 61                                                         |
| Failing tests caught (sum over mutations)              | 475                                                        |
| **Misses**                                             | **0** (the runner's `escapes` is also 0 on every mutation) |
| Shadow runs that fell back                             | 0                                                          |
| Harmless changes                                       | 31, with 0 failing tests                                   |
| Average share of test files reused on harmless changes | 88.0% (from 16 to 59 of 60 per change)                     |

**Mutations by category:** 22 comparison flips (feature1 10, feature2 7, feature3 5), 11 shared-helper return values, 5 JSON fixture corruptions, 5 snapshot-affecting changes, 4 env-default changes, 6 removed or un-exported functions, 4 in test-support, 4 in test files.

**Corrected during the run:** one mutation (`sh-sku-pattern`) broke no test, so it was replaced. That was an audit gap, not a miss.

**Why harmless reuse is not 100%:** a comment in a shared helper changes the bytes many files load, so those files rerun. Reuse compares content, not meaning.

**Exit check:** passes. 61 mutations (at least 50 required), **0 misses**.

## Phase 6–7 on GitHub (2026-12-19, in progress)

The plan's separate sandbox repo was replaced by `.github/workflows/orange.yml`, which runs the real Action (`uses: ./`) on `demo/orange` inside this repo. This removes gate G2. First run on GitHub (pull request #4, shadow mode, no baseline yet): Orange's full suite passed (291 passed, 5 skipped), the CI ONCE step took 4 m 40 s, and the `ci-once-proof` artifact uploaded. Baselines save only on a push to the default branch, so the Orange day sequence waits until the default branch is `main`.

## v1-ready: real-world test commands and a local Action harness (2026-12-19)

**Built:** zero-config detection of real test commands (`jest --coverage --verbose`, `--config` in any folder, `jest.config.ts/.mjs/.mts/.cts`, env prefixes such as `cross-env TZ=UTC jest`, `node <flags> jest.js`), with the command's flags and env part of the baseline key (`packages/core/src/jest-command.ts`, `packages/runner/src/decide.ts`). Also `e2e/local-action.mjs`, which runs the bundled Action on a local folder with a simulated GitHub environment, and `e2e/replay.mjs` for the Phase 9 replay (not yet run).

**Checks**

- `npm run check`: 183 tests pass, 1 skipped (opt-in integration). `dist/` rebuilt; the build is byte-for-byte reproducible.
- Mutation audit rerun on this code (Node 26.8.1): 61 mutations, 475 failing tests caught, **0 misses**, harmless reuse 88.0%.
- Local trial of `dist/index.js` on a fresh copy of Orange (`e2e/local-action.mjs`, local cache, this machine):

| Event and mode                                         | Files run | Reused | Exit | Wall-clock |
| ------------------------------------------------------ | --------- | ------ | ---- | ---------- |
| push, shadow (records the baseline)                    | 60        | 0      | 0    | 87.9 s     |
| pull_request, enforce, comment added to `coupons.ts`   | 8         | 52     | 0    | 11.2 s     |
| pull_request, enforce, breaking change in `coupons.ts` | 8         | 52     | 1    | 11.2 s     |

The breaking change failed the job, as it must. Escapes were 0 in every run.

## v1 readiness: real-world test commands (2026-12-19)

**Why:** a survey of 7 single-package Jest repositories (class-validator, class-transformer, tsyringe, react-hook-form, immutable-js, swr, ts-jest) found that only `swr` (plain `jest`) would have been selected for; every other test script fell back. Real scripts use `--coverage --verbose`, `--config <path>`, `-c=jest.config.ts`, `.mjs` configs and env prefixes.

**Built:**

- `packages/core/src/jest-command.ts`: `parseTestCommand` follows `npm test` / `yarn x` / `pnpm x` into `package.json` scripts, accepts env prefixes (`TZ=UTC jest`, `cross-env`), `node <flags> .../jest.js`, `--config`/`-c`, and flags that do not change which tests run. It refuses (full run, with the reason and the fix) compound scripts, `pre`/`post` script hooks, test path arguments, `-t`, `--shard`, `-u`, `--env`, `--reporters` and anything unknown.
- The command's signature is part of the envKey: results recorded under one flag set are never reused under another. A config file under any name is a global input.
- `packages/runner/src/jest-config.ts`: `.ts`, `.mts`, `.cts` and `.mjs` configs (and ESM `.js`) load through the user's own `jest-config` `readInitialOptions`, in the generated config too. Config `rootDir` is honoured for `<rootDir>` in referenced files.
- Paths: the project root is resolved to its real path. A workspace reached through a symlink (macOS `/var` → `/private/var`) made Jest's real paths look outside the project and selected nothing.
- Enforce receipts warn that coverage covers only the files that ran.
- `orchestrator.ts` split into `orchestrator.ts` (214 lines) and `decide.ts` (235 lines).

**Checks:** `npm run check` passes (183 unit tests). `npm run test:fixtures` passes (35 tests, including 4 new ones that drive real Jest 30 with `jest.config.ts`, `jest.config.mjs`, an ESM `jest.config.js`, a `--config` file in a subfolder with its own `rootDir`, `--coverage` and an env prefix).

**Mutation audit rerun on the new code** (2026-12-19 11:18 UTC, Node 26.8.1, macOS): 61 breaking mutations, 475 failing tests caught, **0 misses**, 31 harmless changes with 0 failing tests, **88.0%** average reuse on harmless changes. Same as the Phase 8 run. (A first rerun showed 0.0% reuse: the audit harness passed its own repo view built from the symlinked temp path. The Action does not pass one. Fixed in the harness.)

**class-validator** (MIT, Jest 29.7, ts-jest, 15 test files, 806 tests, test script `jest --coverage --verbose`; local run of the bundled Action, Node 26.8.1): before this change it fell back ("test script is not plain jest"). After: a push recorded a baseline (15 files, 806 tests, 6.8 s step); an unchanged pull request in shadow mode reported "would reuse 15 of 15"; a pull request in enforce mode with a change to `src/decorator/string/IsEmail.ts` ran 13 of 15 files (12 that load it, plus 1 sampled check) and reused 2, escapes 0.

## Phase 9: real-world validation (2026-12-19)

**Project:** `typestack/class-validator` (MIT; Jest 29 and ts-jest; 15 test files, 747–806 tests). See DECISIONS D9. It is far smaller than the plan's 2–10 minute target.

**Method:** a baseline at commit `6095639`, then a replay of the next 30 first-parent commits of `develop` through the real runner. Each commit gets one `runOnce`, in shadow mode with `trusted: true`: a recorded full run, selection against the parent's baseline, escapes counted, and a new baseline saved. `npm ci` reran only when the lockfile or `package.json` changed (18 times). The run used `npm run build:recorder && npx vitest run -c e2e/vitest.realworld.config.ts`. Results are in `e2e/results/realworld-replay.{md,json}`.

**Result** (Node 22, 4 shared cores, so timings are indicative):

| Measure                                              | Result                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| Commits replayed / skipped                           | 30 / 0                                                                         |
| **Misses**                                           | **0** (escapes 0, fallbacks 0)                                                 |
| Average share of test files enforce mode would reuse | 16.9%                                                                          |
| Commits that would reuse every file                  | 4 (README, changelog, dependabot config)                                       |
| Commits forced to a full run by a global input       | 20 (17 lockfile, 1 `package.json`, 1 workflow, 1 `tsconfig.spec.json`)         |
| Full-run wall-clock, all commits                     | 236.5 s measured                                                               |
| Enforce-mode time, all commits                       | about 204.4 s (**estimate**, optimistic: it ignores Jest and ts-jest start-up) |

**Honest reading:**

- 0 misses is weak evidence here: no commit in the window had a failing test. The Phase 8 mutation audit remains the strong safety proof.
- Reuse is low for this project. Most of its tests import the `src/index.ts` barrel, which loads every module, and dependency-bot lockfile bumps dominate its history.
- These numbers are not used for savings claims. All findings are in `docs/LIMITATIONS.md` under "Real-world replay findings".

**Exit check:** partly met. Replayed 30 commits with 0 misses, and recorded reuse, time and incompatibilities. Not met: the suite size (2–10 minutes).

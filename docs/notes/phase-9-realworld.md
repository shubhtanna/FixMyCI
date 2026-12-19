# Phase 9 notes: real-world replay

## Project chosen: typestack/class-validator

- **Licence:** MIT (`package.json` `license`, `LICENSE`).
- **Jest:** 29 (`jest ^29.7.0`, `ts-jest ^29.1.2`, preset `ts-jest`, `testEnvironment: node`), config in `jest.config.js`.
- **Layout:** single package, no `workspaces`, `package-lock.json`, no Jest `projects`, no `coverageThreshold`, default reporters. Tests need no network or database.
- **History:** 754 first-parent commits on `develop` (the default branch); the replayed window runs from 2024-04-11 to 2026-02-26 and mixes Dependabot bumps, releases, docs and 6 feature/fix commits.
- **Suite:** 15 test files, 747 tests at the baseline commit (806 at the newest). About 7 s for a plain `npx jest --ci` and about 8 s for a recorded run on this machine. **This is far below the 2–10 minute target.** I took it as the best compatible candidate I could verify in the time:
  - `typestack/class-transformer`: MIT, single package, but Jest 26 (older than the Jest 29/30 the recorder was tested on) and a 15-file suite of similar size; last commit 2025-01.
  - `microsoft/tsyringe`: MIT, but Jest 24, yarn, and a test script that runs lint first.
  - `tj/commander.js`: MIT, but it now uses `node --test`, not Jest.
- **Compatibility gap:** the project's `test` script is `jest --coverage --verbose`, which CI ONCE treats as unsupported (it cannot preserve extra flags). The replay passes `testCommand: "npx jest"`, which is what a user would set as `test-command`.

## Method

- Clone: `git clone https://github.com/typestack/class-validator /home/user/realworld/class-validator` (outside FixMyCI).
- `e2e/realworld-replay.ts` drives the runner's own `runOnce` (same wiring as `e2e/mutation-audit.ts`: `LocalFolderStore` in a temp folder, `createJestDriver`, a wrapped `spawnExec` that reads every Jest `--json` pass, `jest-bin` = `node node_modules/jest/bin/jest.js --maxWorkers=4`, envKey with Jest major 29).
- Commits: `git rev-list --first-parent --max-count=31 develop`, reversed. The oldest (`6095639`) is the baseline: `npm ci --ignore-scripts`, then `runOnce` with `mode: full`, `trusted: true`. It must save a baseline or the replay stops.
- Each later commit: checkout, `npm ci --ignore-scripts` only if `package-lock.json` or `package.json` differ from the last installed commit (18 reinstalls), then **one** `runOnce` with `mode: shadow`, `trusted: true`. That is exactly what the Action does on a push to the default branch in its default mode: a recorded full run, the selection against the stored (parent's) baseline, escapes counted, and a new baseline saved when green. So the shadow comparison and the trusted baseline advance are the same Jest run; no doubled cost.
- Per commit it records: files total, what selection would run and reuse (`proof.json` `wouldReuse`/`run`), the full-run reason, failing tests in any pass, **misses** (failing tests in would-reuse files), runner escapes, fell-back and reason, whether a baseline was saved, measured wall-clock of the run, and the sum of the parent baseline's per-file durations for the files selection would run.
- Enforce estimate (labelled an estimate): per commit, measured wall-clock × (baseline file-time of the files selection would run ÷ baseline file-time of all files). It ignores Jest/ts-jest start-up, which a selective run still pays, so it is optimistic for a suite this small.
- Skip rule: a commit whose install fails is skipped and counted. None were.

## Commands

```
npm run build:recorder
cd /home/user/realworld && git clone https://github.com/typestack/class-validator
cd class-validator && git checkout --detach HEAD~30 && npm ci     # pre-install so jest's version can be read
cd /home/user/FixMyCI && npx vitest run -c e2e/vitest.realworld.config.ts
# env: REPLAY_ROOT (default /home/user/realworld/class-validator), REPLAY_BRANCH (develop),
#      REPLAY_COUNT (30), REPLAY_REPO, REPLAY_DEBUG=1 for runOnce logs
```

Files: `e2e/realworld-replay.ts` (replay and report), `e2e/realworld-replay.audit.ts` (vitest entry, asserts 0 misses), `e2e/vitest.realworld.config.ts`, results in `e2e/results/realworld-replay.{json,md}` and `realworld-replay.progress.log`. Typecheck: `npx tsc --noEmit -p tsconfig.json` (clean for these files); `npx biome check` shows only `any` warnings, as in `mutation-audit.ts`.

## Results (2026-12-19, Node 22.23.5, 4 shared cores: timings indicative)

- Commits replayed: **30 of 30**, 0 skipped. Baseline `6095639`: 15 files, green, 8.6 s.
- **Misses: 0.** Runner escapes: 0. Fallbacks: 0. Every commit was green and saved a new baseline.
- Average share of test files enforce mode would reuse: **16.9%**.
  - 4 commits reuse all 15 files (README, changelog, `.github/dependabot.yml`).
  - 6 commits reuse 2–3 files (source changes; barrel imports make most tests depend on every decorator).
  - 20 commits run everything: 17 × `package-lock.json`, 1 × `package.json`, 1 × CI workflow file, 1 × `tsconfig.spec.json`.
- Total full-run wall-clock (measured, recorded runs): **236.5 s**. Estimated enforce-mode time: **204.4 s (estimate)**, about 14% less, and optimistic (start-up cost ignored).
- Whole replay took 5 min 24 s including installs.

## Open issues

- **0 misses is weak evidence here:** no commit in the window had a failing test, so no real regression was exercised. The Phase 8 mutation audit remains the stronger proof. A follow-up could replay a window with known red commits, or revert each fix commit's source change under its new tests.
- The suite is far smaller and faster than the 2–10 minute target; a larger Jest 29/30 single-package TypeScript project was not found in the time box. Reuse and time numbers from this replay should not be used for savings claims.
- The project's real test script (`jest --coverage --verbose`) would fall back; the replay used `npx jest`.
- `proof.json` marks every file `new` when a global input forced the full run (cosmetic; `fullRunReason` has the real reason).
- `.ci-once/` is left untracked in the clone (outside FixMyCI).

## Text for docs/DECISIONS.md (for the lead to copy)

> **D-P9 Real-world replay project (2026-12-19).** Chose `typestack/class-validator` (MIT, Jest 29 + ts-jest, single package, npm lockfile, no `projects`/`coverageThreshold`/custom reporters, no network or DB). Verified from the clone's `package.json`, `jest.config.js` and `LICENSE`. Its suite is 15 files and about 8 s locally, far below the 2–10 minute target; recorded honestly. Rejected: `class-transformer` (Jest 26, similar size), `tsyringe` (Jest 24, yarn, lint in test script), `commander.js` (moved to `node --test`). The project's `test` script has `--coverage --verbose`, which CI ONCE cannot preserve, so the replay sets `test-command: npx jest`. Method: one `runOnce` per commit with `mode: shadow`, `trusted: true` (the push-to-default-branch path), so the shadow comparison and the baseline advance are the same run. Result: 30 commits, 0 misses, 16.9% average would-reuse share, 236.5 s measured vs 204.4 s estimated enforce time.

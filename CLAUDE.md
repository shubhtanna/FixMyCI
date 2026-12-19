# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

This repository builds **CI ONCE**: a GitHub Action that runs only the Jest test files a change can affect. It reuses earlier passing results for test files whose recorded inputs are byte-for-byte unchanged, and it writes proof for every reuse. The full spec is `PLAN.md`, amended by `docs/PLAN-ADDONS.md`, which wins wherever they conflict (default shadow mode, zero-config, hashed env values, negative dependencies, rolling cache key). Treat the two together as the source of truth. Work through its phases in order (0–8 is the MVP; 9–11 is the public launch) and stop only at its human gates (G1–G5: GitHub auth, repo creation, making the repo public and releasing, Marketplace, npm).

If the code below doesn't exist yet, you are at Phase 0. Update this file as real commands and structure appear.

## Commands

- `npm run check`: typecheck, lint and unit tests (vitest). It must pass before every phase commit.
- Run a single unit test: `npx vitest run path/to/file.test.ts` (add `-t "name"` to pick one test).
- Bundle the Action: `ncc` builds `dist/index.js`. `dist/` is committed and CI verifies it is up to date, so rebuild after any change to `src/` or `packages/`.
- Demo app: `cd demo/orange && npm test` (Jest with ts-jest; a full run is meant to take 2.5–3.5 minutes).

## Architecture (planned layout, PLAN.md §6)

- `action.yml` + `src/`: the Action entry point. It only wires things together: events (`push`, `pull_request`, `merge_group`, `schedule`), overrides (the `ci-once:full` label, `[ci full]` in a commit message, `mode`), the Actions cache, artifacts and outputs.
- `packages/core/`: pure logic with no side effects. It covers fingerprints, global-input checks, selection, merging results, reports, and zod schemas for `baseline.json`, `proof.json` and `report.json`.
- `packages/jest-recorder/`: a Jest test environment, setup file and reporter used on trusted full runs. For each test file it records the modules loaded, `fs` reads, snapshot files and `process.env` keys that were read. It marks a test file **tainted** if it spawns a child process or worker, opens a network connection, or reads files outside the project root.
- `demo/orange/`: the demo app. `shared/` is used by both feature1 and feature2, so a change there must select both.
- `fixtures/F1–F10`: small Jest projects, each with a hand-written expected selection.
- `e2e/`: scripts driven by `gh` against the private `ci-once-sandbox` repo (`orange-day.ts`, `mutation-audit.ts`).

**Run flow:** compute `envKey` (OS, CPU architecture, Node version, Jest version, matrix values, schema major version) → restore the baseline → hash the global inputs (any difference forces a full run) → for each test file, reuse it only if it isn't new, tainted or flaky, passed in the baseline, and its fingerprint matches; otherwise run it → run the selected set through a generated `.ci-once/jest.selected.config.cjs` (never as a long list of command-line paths) → merge results → write the summary and artifacts → save a new baseline under the key `ci-once-<envKey>-<sha>`, but only on a trusted run.

## Invariants (do not weaken)

- **Never report a wrong green.** When unsure, run the test.
- **Fail safe:** any internal error, corrupt baseline or unknown `schemaVersion` falls back to the user's full `test-command`, with `fell-back=true` and the reason.
- **Trust boundary:** baselines are written only on a `push` to the default branch, in `auto` or `full` mode, with every test green. Pull requests (forks included), `merge_group` and scheduled runs only read baselines. Never use `pull_request_target`.
- **Fingerprints compare content, not history.** Never mix two hashing schemes in one baseline.
- **Flaky tests:** in baseline runs, retry a failed test file once. If it passes on retry, mark it flaky and don't reuse it until three clean passes on the same fingerprint.
- The mutation audit (Phase 8) must report **0 misses**. Never skip, weaken or delete a check to make it pass.

## Conventions

- TypeScript strict, ESM, Node 20+. Keep files under 300 lines. Comments explain why.
- Allowed dependencies are listed in PLAN.md §2.8. Justify any other dependency in `docs/DECISIONS.md` first.
- Record decisions based on documentation or spikes (with the URL and date) in `docs/DECISIONS.md`. Log each phase in `PROGRESS.md`. After three failed attempts at the same problem, write it up in `BLOCKERS.md` and take the fallback the plan documents.
- Every number in the README, site or pitch must come from a run recorded in `PROGRESS.md`. Label estimates (such as minutes saved) as estimates.

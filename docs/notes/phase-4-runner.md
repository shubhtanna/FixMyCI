# Phase 4: runner (packages/runner)

Written 2026-12-19 by the runner agent. The machine had 4 shared cores and several agents running Jest at the same time, so none of the timings below are final numbers.

## What was built

| File                  | Role                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/exec.ts`         | The only place that spawns processes (`spawnExec`), plus `splitCommand` for `jest-bin` strings such as `npx jest --maxWorkers=4`.                                                                                                                                                                                                          |
| `src/jest-config.ts`  | Finds and loads the user's Jest config (`jest.config.{js,cjs,json}` or `package.json` "jest"; a config may export a function). `.mjs` and `.ts` configs throw `UnsupportedConfigError`, so the run falls back. It also writes the generated `.ci-once/jest.{full,selected,record,retry}.config.cjs` files and resolves `CI_ONCE_BASE_ENV`. |
| `src/jest-run.ts`     | Runs Jest with `--ci --json --outputFile=.ci-once/results.json -c <generated>`, parses the results into `JestFileResult[]`, retries each failed file once when asked (fails then passes means flaky), reads the recorder's `FileRecord`s, and implements `listTests` (`jest --listTests --json`).                                          |
| `src/driver.ts`       | `JestDriver` (`config`, `listTests`, `run(files or null, {record, retry})`). The orchestrator's only view of Jest, so tests can fake it.                                                                                                                                                                                                   |
| `src/store.ts`        | `BaselineStore` interface, `LocalFolderStore` (gzip JSON, atomic rename), A5 hash interning (`internHashes` and `expandHashes`), a 50 MB warning and a 200 MB cap (over the cap, nothing is saved).                                                                                                                                        |
| `src/report.ts`       | `buildReport` (RunReport), `buildProof` (proof.json), `topReason`, `parallelFactor`.                                                                                                                                                                                                                                                       |
| `src/receipt.ts`      | Receipt markdown (B8), billing math, the enforce suggestion (B7), `PROOF_ARTIFACT = "ci-once-proof"`.                                                                                                                                                                                                                                      |
| `src/orchestrator.ts` | `runOnce(opts, deps) -> { report, receipt }`. Writes `receipt.md`, `report.json` and `proof.json` to `outDir`.                                                                                                                                                                                                                             |

The orchestrator's control flow:

- Any exception runs `opts.testCommand` through the shell, with `fellBack=true` and `reason = "internal error: …"`, or `"unsupported setup: …"` for core's `detectUnsupported` or the runner's own config checks.
- An unreadable or corrupt baseline, or an unknown schema, is a full run with `fellBack=true` and the reason `baseline unreadable` (PLAN §6.10). A missing baseline is a normal full run with `fellBack=false`.
- A trusted push, `forceFull`, `full`, `shadow` or `audit` means a full run. Recording and the single retry happen only when the run is trusted. Shadow and audit also call `select()` with sampleRate 0 and count escapes (files selection would have reused that failed in the full run). Any escape in audit mode, or in a trusted run, invalidates the baseline. The baseline is saved only when the run is trusted, everything is green and there were 0 escapes. `baseline.shadow` keeps `firstRunAt` and adds 1 to `runs` in shadow mode.
- In enforce mode, if there is no baseline or `fullRunReason` is set, the full suite runs and the reason goes in the receipt. Otherwise only `selection.run` runs through the selected config, including sampled files (default 5%). If Jest skips a selected file, the run falls back. If a sampled file's result differs from its baseline result, the runner invalidates the baseline, runs the full test command, and reports `fellBack=true`, `escapes=N` and the mismatching files (A4).
- The job passes only if Jest exited 0, nothing failed, and every expected file has a result.

## Decisions (with sources)

1. **Restricting a run to exact files (PLAN §6.7 spike).** Source: Jest 30.5.2 `node_modules/jest-config/build/index.js` `normalize()` (demo/orange/node_modules). Setting both `testMatch` and `testRegex` throws. A non-empty `testRegex` with no `testMatch` makes Jest set `testMatch = []`. `@jest/core` SearchSource matches `testRegex` against the absolute path. So the generated config does `delete c.testMatch; c.testRegex = ["^<escaped absolute path>$", …]`, and no paths go on the command line. This was verified for real on Orange: scenario (a) ran exactly 5 files.
2. **Generated config shape.** It `require`s the user's config, awaits it if it is a function, spreads it, and sets an absolute `rootDir` (Jest's default rootDir would otherwise be `.ci-once/`) and `cacheDirectory: .ci-once/jest-cache`. The record config also sets `testEnvironment` to the recorder's `environment.js`. The env vars follow `packages/jest-recorder/test/harness.mts`, and `NODE_OPTIONS` is appended to, not replaced.
3. **Billing.** "GitHub rounds the minutes and partial minutes each job uses up to the nearest whole minute." Standard Linux 2-core x64 (`actions_linux`) costs **$0.006/min**. Sources: https://raw.githubusercontent.com/github/docs/main/content/billing/reference/actions-runner-pricing.md and https://raw.githubusercontent.com/github/docs/main/data/reusables/billing/actions-standard-runner-prices.md, read 2026-12-19 (docs.github.com is not reachable from here). `saved = max(0, ceil(fullEstimateMin) − ceil(actualMin))`. The rate is a parameter (`ratePerMinute`; `null` prints "dollar rate unknown").
4. **Full-run estimate.** `wallMs + Σ(reused files' baseline durations) × parallelFactor`. `parallelFactor = min(1, wallMs / Σ fresh durations)`, or 1 when nothing ran. Summing durations alone overstated by a factor of 4: on Orange, scenario (a) claimed a 9m 24s full-run estimate against a measured 2m 09s full run. The scenario receipts below were rendered **before** this fix, so their "full run estimate" and "billed saved" lines are inflated. The estimate is still rough when few files run, because Jest's start-up dominates, and when nothing runs, because the factor is then 1. It is labelled an estimate everywhere.
5. The runner uses core's `createRepoView`, `detectUnsupported` and `core` (CoreApi). It does not keep its own copy of them.

## Tests

- `npx vitest run packages/runner`: **34 passed** (5 files: receipt 9, jest-run 8, orchestrator 14, store 3).
- `npx tsc --noEmit -p tsconfig.json`: no errors in `packages/runner`.
- Orange scenarios: `npx vitest run -c packages/runner/test/scenario.vitest.config.ts`. This is not part of `npm test`. It copies demo/orange to the scratchpad, symlinks `node_modules`, and uses `LocalFolderStore`, `jestBin: "npx jest --maxWorkers=4"`, real core and the real recorder. It passed in about 9 minutes.

## Orange scenario receipts (run 2026-12-19, before the estimate fix in decision 4)

### baseline (trusted push, full + record)

```
CI ONCE ✅ shadow: ran all 60 test files · would reuse 0 of 60 test files, escapes 0
Time: 2m 37s
Why tests ran: push to the default branch always runs everything and records a new baseline
Proof: download the ci-once-proof artifact to check every reuse
```
ran: (none)…

### shadow PR, no change

```
CI ONCE ✅ shadow: ran all 60 test files · would reuse 59 of 60 test files, escapes 0
Time: 2m 09s  (with enforce, estimate: 0s)
Baseline: c0, recorded 2 min ago
Why tests ran: not-passed (1 file)
Proof: download the ci-once-proof artifact to check every reuse
```
ran: src/feature3/geo.network.test.ts…

### (a) feature2-only change: src/feature2/coupons.ts

```
CI ONCE ✅  5 of 60 test files run · 55 reused · 25 of 296 tests run
Time: 14s  (full run estimate: 9m 24s · about 9m 10s saved)
Billed: about 9 min saved (estimate, each job rounded up to a whole minute) · about $0.054 at $0.006/min
Baseline: c0, recorded 2 min ago
Why tests ran: src/feature2/coupons.ts changed (4 files)
Proof: download the ci-once-proof artifact to check every reuse
```
ran: src/feature2/checkout.flow.test.ts, src/feature2/coupons.apply.test.ts, src/feature2/coupons.discount.test.ts, src/feature2/coupons.expiry.test.ts, src/feature3/geo.network.test.ts…

### (b) shared change: src/shared/validate.ts

```
CI ONCE ✅  44 of 60 test files run · 16 reused · 216 of 296 tests run
Time: 1m 08s  (full run estimate: 3m 25s · about 2m 17s saved)
Billed: about 2 min saved (estimate, each job rounded up to a whole minute) · about $0.012 at $0.006/min
Baseline: c0, recorded 4 min ago
Why tests ran: src/shared/validate.ts changed (43 files)
Proof: download the ci-once-proof artifact to check every reuse
```
ran: src/feature1/discount.best.test.ts, src/feature1/discount.bulk.test.ts, src/feature1/discount.fixed.test.ts, src/feature1/discount.percent.test.ts, src/feature1/invoice.lines.test.ts, src/feature1/invoice.snapshot.test.ts, src/feature1/order.create.test.ts, src/feature1/order.lines.test.ts, src/feat…

### (c) README change

```
CI ONCE ✅  1 of 60 test files run · 59 reused · 5 of 296 tests run
Time: 3s  (full run estimate: 10m 09s · about 10m 06s saved)
Billed: about 10 min saved (estimate, each job rounded up to a whole minute) · about $0.060 at $0.006/min
Baseline: c0, recorded 4 min ago
Why tests ran: not-passed (1 file)
Proof: download the ci-once-proof artifact to check every reuse
```
ran: src/feature3/geo.network.test.ts…

### (d) lockfile change

```
CI ONCE ✅  60 of 60 test files run · 0 reused · 296 of 296 tests run
Time: 1m 26s  (full run estimate: 1m 26s · about 0s saved)
Billed: about 0 min saved (estimate, each job rounded up to a whole minute) · about $0.000 at $0.006/min
Baseline: c0, recorded 5 min ago
Why tests ran: global: package-lock.json
Proof: download the ci-once-proof artifact to check every reuse
```
ran: src/feature1/discount.best.test.ts, src/feature1/discount.bulk.test.ts, src/feature1/discount.fixed.test.ts, src/feature1/discount.percent.test.ts, src/feature1/invoice.lines.test.ts, src/feature1/invoice.snapshot.test.ts, src/feature1/order.create.test.ts, src/feature1/order.lines.test.ts, src/feat…

How to read these:

- (a) and (b) select what the plan expects. (a) ran only feature2 files, the ones that load `coupons.ts`. (b) ran feature1, feature2 and the shared `validate.*` tests, and reused feature3, `money.*` and `tax.*`.
- (d) is a full run, with the global-input reason.
- (c) ran **1** file, not 0: `src/feature3/geo.network.test.ts`. All 5 of its tests are `skipped` in the baseline (they are env-gated), and core never reuses a file that did not pass (`not-passed`). That is conservative and correct, but the exit wording "README runs zero files" holds only for files that passed.
- The baseline receipt says "would reuse 0 of 60" because no baseline existed before it.
- The baseline was 13.5 KB gzipped and interned.

## Open issues

- **Inflated savings in the receipts above.** Fixed afterwards in decision 4, but the scenarios were not re-run with the fix, for lack of time. Re-run them before pasting numbers into PROGRESS.md.
- The Action bridge (`src/runner-bridge.ts`) passes `repo: createRepoView(a.root)` without `{ jestConfig }`, so files the Jest config references (setupFiles and the like) are not global inputs through that path. The runner's own default passes `jest.config`. Suggestion: drop `repo` from the bridge, or pass the config.
- `.mjs` and `.ts` Jest configs fall back (UnsupportedConfigError). Supporting them would need `jest --showConfig` or a loader.
- Retry happens only in trusted (recording) runs. In enforce and shadow runs on pull requests, a flaky failure fails the job (C13's retry-everywhere is not done).
- Billing rounding is applied to the CI ONCE step, not to the whole job. The job's other steps (checkout, `npm ci`) shift where the minute boundaries fall. It is labelled an estimate.
- The shadow-mode receipt line in the trusted-push case says "would reuse 0 of 60" on a first run. That is honest, but it could say "first run" instead.

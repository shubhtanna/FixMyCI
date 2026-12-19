# Phase 8 notes: the mutation audit

## What is in `e2e/`

- `e2e/mutations.ts`: 61 breaking mutations and 31 harmless changes of `demo/orange`. Each is a find/replace on one file (the find string must occur exactly once; the audit checks), or for harmless changes, a new file.
- `e2e/mutation-audit.ts`: the audit. It copies `demo/orange` to a temp dir (no `node_modules`; a symlink to the real one), then:
  1. makes a trusted baseline with the runner's own `runOnce` (`mode: full`, `trusted: true`, `LocalFolderStore` in a temp folder);
  2. for each mutation: applies it, runs `runOnce` in `shadow` mode (untrusted: selection plus a full run), reverts it;
  3. records failing tests (read from every Jest `--json` pass, first run and the single retry, through a wrapped `ExecFn`), the files selection would have reused (`proof.json` `wouldReuse`), **misses** = failing tests in would-reuse files, and the runner's own `escapes` count as a second opinion;
  4. for harmless changes: failing tests (must be 0) and the would-reuse share.
     If `runOnce` is missing it falls back to core's `select` + `buildBaseline` on a recorded run, and if core is missing too, to plain full runs (verify-only).
- `e2e/mutation-audit.audit.ts` + `e2e/vitest.audit.config.ts`: runs the audit under vitest (vitest maps the packages' `.js` import specifiers to `.ts`; Node 22 type stripping does not) and writes `e2e/results/mutation-audit.{json,md}`. It asserts: every mutation fails at least one test, every harmless change fails none, and 0 misses. `AUDIT_ONLY=id1,id2` runs a subset (writes `.partial` files).
- `e2e/report.ts`: the markdown table.
- `e2e/results/mutation-audit.progress.log`: one line per mutation as the audit goes.

Speed settings, which change timing only, not which tests can fail: `ORANGE_INTEGRITY_ROUNDS=20` (new env override in `demo/orange/test-support/seed.ts`; default stays 700, and the key is recorded as an env input like any other), `--maxWorkers=4` in `jest-bin`, `CART_MAX_ITEMS` and `ORANGE_NETWORK_TESTS` unset. `test-command` is `npm test`: the runner rejects a test command with extra flags as an unsupported setup (it fell back on the first try, which the audit now treats as an error for the baseline).

## Mutations by category (61)

| Category        | Count | Where                                                                                                             |
| --------------- | ----- | ----------------------------------------------------------------------------------------------------------------- |
| comparison-flip | 22    | feature1 (10), feature2 (7), feature3 (5)                                                                         |
| shared-return   | 11    | money.ts (7), validate.ts (4)                                                                                     |
| json-fixture    | 5     | tax-rates.json, including invalid JSON and a deleted entry                                                        |
| snapshot-string | 5     | invoice.ts (4) and one edit of the stored `.snap`                                                                 |
| env-default     | 4     | limits.ts (default 60, default 49, zero accepted, unset returns 0)                                                |
| delete-export   | 6     | `percentOf` and `validateSku` deleted; `formatMoney`, `validateQuantity`, `itemCount`, `maxCartItems` un-exported |
| test-support    | 4     | seed.ts (3), suite.ts (1)                                                                                         |
| test-file       | 4     | one expectation each in feature1, feature2, feature3, shared                                                      |

Harmless (31): 16 appended comments across shared/feature1/feature2/feature3 and one test file, 2 README edits, 3 new unrelated files (doc, changelog, text), 4 whitespace edits, 3 local renames, 3 unused exported constants in feature3.

## How each mutation was verified to break tests

The audit itself is the check: each mutation's shadow run does a full Jest run, and the test asserts `failingTests > 0` for every mutation (a type error or missing export counts: ts-jest reports it and the suite fails, logged as `(suite failed to run)`). A mutation that breaks nothing fails the audit and must be replaced, not removed from the check.

## Results

Full audit, 2026-12-19 10:26–10:37 UTC, Node 22.23.5, shared 4-core container (timings not meaningful), runner `runOnce` in shadow mode + `LocalFolderStore`. Details: `e2e/results/mutation-audit.md` / `.json`.

| Measure                                                | Result                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| Breaking mutations                                     | 61, every one fails at least one test                               |
| Failing tests caught (sum over mutations)              | 475                                                                 |
| **Misses**                                             | **0** (and the runner's own `escapes` count is 0 on every mutation) |
| Shadow runs that fell back                             | 0                                                                   |
| Harmless changes                                       | 31, 0 failing tests                                                 |
| Average share of test files reused on harmless changes | 88.0% (range 16–59 of 60 per change)                                |

History: the first full run (10:11–10:25) had 0 misses too, but mutation `sh-sku-pattern` (`[A-Z]{3}` → `[A-Z]{2,3}`) broke no test, so the audit failed its own "every mutation breaks something" check. It was replaced by `[A-Za-z]{3}` (lowercase accepted), which fails `validate.sku.test.ts`, and the whole audit was rerun. No recorder or selector miss was found.

Why harmless reuse is not 100%: a comment in a shared helper changes bytes that many test files load, so they rerun (`validate.ts`: 16 of 60 reused; `money.ts`: 27 of 60); this is by design (content, not semantics). Docs and new non-module files keep 59 of 60 (one file always runs; most likely the skipped `geo.network.test.ts`, which has no passing record; not checked).

Numbers for the README must be copied into PROGRESS.md (Phase 8 entry) by the coordinator first; the README keeps `TODO(number)` until then.

## Scripts to add to package.json (not edited here)

```json
"audit:mutations": "npm run build:recorder && vitest run -c e2e/vitest.audit.config.ts"
```

Also: `biome lint e2e` reports 16 warnings (template-string style in `mutations.ts`, `any` in the Jest JSON parser); no errors. `tsc --noEmit -p tsconfig.json` shows no errors in `e2e/`.

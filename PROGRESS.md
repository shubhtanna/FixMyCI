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

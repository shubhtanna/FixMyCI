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

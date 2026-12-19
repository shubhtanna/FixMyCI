# Limitations

CI ONCE is new. These are the limits we know about. When a setup is outside them, CI ONCE runs your full test command and says why.

## Supported

- **Jest only.** Vitest is detected and falls back to a full run with a clear reason. Vitest support is on the roadmap.
- **A single package.** npm, yarn or pnpm workspaces and linked monorepo packages fall back to a full run.
- **Linux GitHub-hosted runners.** Other runners may work but are not tested.

## The Actions cache is branch-scoped

GitHub's Actions cache lets a pull request read caches from its own branch and its base branch, not from other branches. So a pull request reuses results recorded on the default branch, but two pull requests never share results. A hosted cross-branch store is on the roadmap, not built.

## What the recorder cannot see

- **Async reads outside the repo by a dependency.** An outside-root read taints a file only when project code is on the call stack. A dependency that reads a file outside the project asynchronously, with no project frame on the stack, is not caught (`docs/DECISIONS.md`, D8 item 4).
- **Transformers outside the allow-list.** Reads made only by ts-jest, TypeScript, Babel, SWC or esbuild are not attributed to the test. Another transformer would need adding to that list; until then its reads may be over-attributed (extra runs, which is safe) or need review.
- **Type-only imports through path aliases.** Static widening follows relative imports. Type-only imports written through TypeScript `paths` aliases or Jest's `moduleNameMapper` are not followed. Modules that actually load are still recorded at runtime; only type-only edges through aliases are missed, which matters if a type change should make a test fail to compile.
- **Localhost exception.** A connection to a port that a server in the same process listens on does not taint the file (supertest-style tests). A connection to anything else does.

## Setups that fall back to a full run

- Workspaces or linked monorepo packages.
- Coverage thresholds (a partial run cannot check them).
- Jest `projects`.
- Custom reporters CI ONCE cannot preserve.
- Jest flags it does not recognise.
- Matrix jobs where the matrix values are missing.
- Vitest.

## Measurements

Timing numbers in this repository come from shared machines and are logged with their setup in `PROGRESS.md`. Your repository's numbers will differ; shadow mode reports them before anything changes.

## Real-world replay findings (Phase 9, typestack/class-validator)

These come from replaying 30 merged commits of `typestack/class-validator` (MIT, Jest 29, ts-jest) locally through the runner. Full results: `e2e/results/realworld-replay.md`.

- **The project's own test script is not supported as is.** Its `test` script is `jest --coverage --verbose`. CI ONCE cannot preserve extra flags, so with the default `test-command` it would fall back to a full run on every commit. The replay used `test-command: npx jest`, which a user would have to set by hand. Coverage collection is then not part of the CI ONCE run.
- **Dependency bumps rerun everything.** `package-lock.json` and `package.json` are global inputs, so any dependency or version bump forces a full run. In this history that was 18 of 30 commits (17 lockfile, 1 package.json only). Projects with frequent Dependabot or release commits will see little reuse on those commits.
- **CI workflow and tsconfig edits rerun everything.** A change to `.github/workflows/*.yml` (a Codecov tweak) and to `tsconfig.spec.json` each forced a full run. This is by design and safe, but it costs reuse.
- **Barrel imports defeat per-file selection.** Most class-validator tests import from the package's `src/index.ts`, which loads every decorator. A one-file change to a single decorator therefore reran 12 or 13 of 15 test files. Reuse is only as fine-grained as the project's import graph.
- **A new source file reruns its directory's dependants.** Adding a decorator file reran one more test file (`dir-changed`), as the negative-dependency rule intends.
- **Small suite.** The suite is 15 files and runs in about 8 seconds here, well under the 2–10 minute target. Most of a run that short is Jest and ts-jest start-up, which a selective run still pays, so the time estimate in the replay is optimistic for a suite this small.
- **0 misses here is weak evidence on its own.** No commit in this window had a failing test, so the replay shows that selection agreed with full runs and never reused a file it should not have, but it did not see a real regression. The mutation audit (Phase 8) is the stronger evidence for catching failures.
- **Proof wording (cosmetic).** When a global input forces a full run, `proof.json` lists every file's run reason as `new`; the real reason is only in `fullRunReason`.
- **Not hit:** no tainted files, no fallbacks, no nondeterminism expiry, no flaky files, and no ts-jest or recorder problems on Jest 29 (only ts-jest's own deprecation warning about `globals` config).

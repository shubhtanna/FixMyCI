# Limitations

CI ONCE is new. These are the limits we know about. When a setup is outside them, CI ONCE runs your full test command and says why.

## Supported

- **Jest only.** Vitest is detected and falls back to a full run with a clear reason. Vitest support is on the roadmap.
- **A single package.** npm, yarn or pnpm workspaces and linked monorepo packages fall back to a full run.
- **Linux GitHub-hosted runners.** Other runners may work but are not tested.

## Test commands CI ONCE can reproduce

CI ONCE reads your test command (the `test-command` input, or the `test` script in `package.json`, followed through `npm run x` / `yarn x` / `pnpm x`) and reruns Jest exactly as it would run. It handles:

- `jest`, `npx jest`, `yarn jest`, `pnpm jest`, `pnpm exec jest`, `node_modules/.bin/jest`, and `node <flags> node_modules/jest/bin/jest.js` (for example `--experimental-vm-modules`);
- env assignments in front: `TZ=UTC jest`, `cross-env NODE_ENV=test jest`;
- `--config` / `-c` with a `.js`, `.cjs`, `.json`, `.mjs`, `.ts`, `.mts` or `.cts` config, in any folder;
- flags that do not change which tests run: `--coverage`, `--verbose`, `--silent`, `--runInBand`, `--maxWorkers`, `--testTimeout`, `--bail`, `--detectOpenHandles`, `--forceExit`, `--no-cache` and similar. The flags and env are part of the baseline key, so results recorded under one set are never reused under another.

It falls back to your full test command, with the reason, when the command:

- does more than run Jest (`eslint . && jest`, `run-s lint test`). Fix: set `test-command: npx jest ...` and run the other steps as their own workflow steps;
- has a `pretest` or `posttest` script (npm would run it; a selective run would skip it);
- limits or changes what runs: test path arguments, `-t`, `--shard`, `--onlyChanged`, `-u`, `--env`, `--reporters`, `--json` and any flag not listed above.

**Coverage with reuse:** in `enforce` mode the coverage report covers only the test files that ran. The receipt says so. Upload coverage from full runs (pushes to the default branch), or keep `mode: shadow` on the jobs that upload it.

## The Actions cache is branch-scoped

GitHub's Actions cache lets a pull request read caches from its own branch and its base branch, not from other branches. So a pull request reuses results recorded on the default branch, but two pull requests never share results. A hosted cross-branch store is on the roadmap, not built.

## What the recorder cannot see

- **Async reads outside the repo by a dependency.** An outside-root read taints a file only when project code is on the call stack. A dependency that reads a file outside the project asynchronously, with no project frame on the stack, is not caught (`docs/DECISIONS.md`, D8 item 4).
- **Transformers outside the allow-list.** Reads made only by ts-jest, TypeScript, Babel, SWC or esbuild are not attributed to the test. Another transformer would need adding to that list; until then its reads may be over-attributed (extra runs, which is safe) or need review.
- **Type-only imports through path aliases.** Static widening follows relative imports. Type-only imports written through TypeScript `paths` aliases or Jest's `moduleNameMapper` are not followed. Modules that actually load are still recorded at runtime; only type-only edges through aliases are missed, which matters if a type change should make a test fail to compile.
- **Localhost exception.** A connection to a port that a server in the same process listens on does not taint the file (supertest-style tests). A connection to anything else does.

## Setups that fall back to a full run

- Workspaces or linked monorepo packages.
- Coverage thresholds on runs that collect coverage (`--coverage` or `collectCoverage: true`): a partial run cannot check them. A threshold in a config that never collects coverage is ignored by Jest, so it is fine.
- Jest `projects`.
- Custom reporters CI ONCE cannot preserve.
- Test commands it cannot reproduce (see above).
- Matrix jobs where the `matrix` input is present but cannot be parsed. If you leave the input out in a matrix job, CI ONCE cannot tell: each leg still keys its baseline by OS, CPU, Node and Jest version, but legs that differ only in other matrix values would share one. Pass `matrix: ${{ toJSON(matrix) }}`.
- Vitest.

## Trade-offs we chose for safety

- **New files next to inputs rerun their neighbours.** A test that lists a directory (or loads a module from it) depends on that directory's file list, hashed as a whole. Adding any file there reruns those tests. Safe, but it costs some reuse.
- **The retry is only on trusted runs.** On a push to the default branch a failed test file is retried once, and a pass on retry marks it flaky. Pull request runs do not retry, so a flaky failure fails the pull request as it would without CI ONCE.
- **Billing estimates cover the CI ONCE step only.** The receipt rounds the step's time up to whole minutes the way GitHub bills a job, but it does not know the rest of your job's steps. It is labelled an estimate.

## Runtime

The Action runs on Node 24 (`using: node24`). It has been run on GitHub's hosted Linux runners and locally on Node 22 and Node 26. Your tests run on whatever Node your workflow sets up.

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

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

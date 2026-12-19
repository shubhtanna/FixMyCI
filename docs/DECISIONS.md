# Decisions

Each entry records what was decided, why, and the source it rests on (URL and date checked).

## D1. Lint and format with Biome (2026-12-19)

The plan asks for lint and format scripts, but its allowed-dependency list has no linter. Biome is a single dev dependency that does both, needs no plugin set, and never reaches the Action bundle (`dist/` holds only runtime code). The alternative, ESLint plus typescript-eslint plus Prettier, means three or more packages for the same job.

- Package: `@biomejs/biome` 2.6.11 (checked on npm, 2026-12-19).

## D2. `@types/node` 22 instead of 20 (2026-12-19)

vitest 5.1.2 declares an optional peer of `@types/node` `^22.0.0 || >=24.0.0`, so npm refuses `@types/node@20`. The type definitions only affect typechecking. The Action runs on Node 24 (D3), and the recorder code that runs inside users' Jest must stay Node 20 compatible. The Node 20 limit is enforced by review and by running fixtures on Node 20 in CI from Phase 2 on.

## D3. The Action runs on `node24` (2026-12-19)

GitHub's metadata syntax reference lists only `node24` under "`runs.using` for JavaScript actions": "Use `node24` for Node.js v24." So `action.yml` will declare `using: node24`.

- Source: https://docs.github.com/en/actions/reference/workflows-and-actions/metadata-syntax, read from its source file `content/actions/reference/workflows-and-actions/metadata-syntax.md` in the `github/docs` repo on 2026-12-19, because docs.github.com is not reachable from the build environment.
- The same page says `branding` (a Feather icon and a color) is optional and shows a badge next to the action name in Marketplace. It will be set in Phase 10.

## D4. Toolchain versions (2026-12-19)

TypeScript 7.1.2, vitest 5.1.2, Biome 2.6.11. All are the latest on npm as of this date. Modules are ESM with `NodeNext` resolution, so relative imports carry `.js` extensions. That keeps the recorder loadable directly by Node, without a bundler.

## D5. The demo uses TypeScript 6 and ts-jest 29 (2026-12-19)

ts-jest 29.4.15, the latest, declares `typescript: ">=4.3 <7"` as a peer dependency (checked with `npm view ts-jest peerDependencies`). The plan requires ts-jest for the demo, so `demo/orange` pins TypeScript 6.0.3, the newest release ts-jest accepts. CI ONCE's own code stays on TypeScript 7. The demo has its own `package.json`, so the two never mix.

## D6. Orange runs with `maxWorkers: 1` and does real CPU work in setup (2026-12-19)

The plan wants a full Orange run of 2.5–3.5 minutes, with 2–4 seconds per test file and no sleep padding. With Jest's default parallelism, 60 files of about 3 seconds each finish in about 1 minute on a 4-core runner, and the time changes with the core count. So:

- Each file seeds an in-memory store in `beforeAll` (generating rows, building indexes, running repeated SHA-256 integrity passes). This is CPU work standing in for database seeding.
- `jest.config.cjs` sets `maxWorkers: 1`, as suites that share a database usually do. It lives in the config, not the `npm test` script, so selective runs through a generated config inherit it, and full and selective timings stay comparable.

## D7. Add-ons override v2 (2026-12-19)

The owner's add-ons are saved verbatim in `docs/PLAN-ADDONS.md`, with a map from each item to a phase. Where they conflict with PLAN.md, the add-ons win. The visible consequences: the default mode is `shadow`; enforcing is the one-line `mode: enforce` (v2 called it `auto`); `test-command` becomes optional; env values are hashed; and the cache uses one rolling baseline per environment.

## D8. SPIKE R1: how the recorder captures each test file's inputs (2026-12-19)

**Question:** what is the most reliable way to capture every file each test file depends on, under Jest with ts-jest or Babel?

**Decision:** candidate 1 from the plan, built only on documented interfaces: a custom `testEnvironment` plus a Node preload. Candidates 2 (V8 coverage) and 3 (Jest coverage) were not needed, because candidate 1 met the decision rule on F1–F6.

- **Preload** (`node --require`, set through `NODE_OPTIONS` so Jest's workers inherit it). It patches, in the real Node realm, before Jest loads:
  - `node:vm` `compileFunction`, `Script` and `SourceTextModule`. Every module Jest runs is compiled here under its own filename. This is the module-load record.
  - `fs` read, open and readdir functions (sync, callback and promises). These cover fixtures, JSON, snapshots and directory listings.
  - `child_process`, `worker_threads.Worker`, `net.Socket#connect`, `dgram`, plus Node's documented `net.client.socket` diagnostics channel as a backstop. These produce taint.
- **Environment:** `packages/jest-recorder/src/environment.ts` extends the project's own environment, named in `CI_ONCE_BASE_ENV`. It marks the start and end of each test file and wraps the test's `process.env` in a recording proxy.

**What the spike found, and the fixes:**

1. _File reads alone miss modules._ ts-jest reads each dependency while compiling and puts the source into Jest's shared `cacheFS`, so Jest never reads it again. In F1 the trace showed `a.ts` read only by `TsCompiler.readFile`. Module loads are therefore recorded at `vm` compile time, which every executed module passes through whatever supplied its source.
2. _Transformer reads over-attribute._ ts-jest's type checker reads every file in the program while handling the first test file, so `d.test.ts` "depended" on `a.ts`. Reads whose stack contains a transformer (`ts-jest`, `typescript`, `babel-jest`, `@babel/*`, `@swc/*`, `esbuild`) and no project code are not inputs. Type-only dependencies, which those reads stood for, are added back by static import widening (`packages/core/src/imports.ts`). Over-approximating there is safe.
3. _Jest's own setup reads about 70 env keys_ (CI detection, colour support). One of them, `bamboo_planKey`, matched the secret pattern and tainted every file. An env read counts only if project code is on the stack. After 200 machinery-only reads of one key, the key is counted anyway, to stay conservative.
4. _Outside-root reads by Jest's tooling_ (`/usr/bin/ldd` for libc detection) tainted the first file in each worker. An outside-root read taints only if project code is on the stack. Limitation: a dependency that reads an outside file asynchronously, with no project frame on the stack, is not caught. See LIMITATIONS.
5. _Built-in `fetch` to port 9 never connects:_ port 9 is on the fetch spec's blocked-port list ("bad port"). The F6 fixture now uses an unblocked closed port. A connection to a port that a server in the same process is listening on (supertest style) does not taint.

**Result on F1–F6:** recorded inputs plus widening equal the hand-written expected sets exactly. Env keys and taint kinds also match. The suite is `npm run test:fixtures`, 23 checks.

**Sources:**

- Jest configuration docs (`testEnvironment`, custom environments, `runtime`), read from `docs/Configuration.md` in the `jestjs/jest` repo on 2026-12-19 (jestjs.io is not reachable from the build environment).
- Jest 30.5.2 source in `node_modules` (`jest-runtime` `compile()` uses `vm.compileFunction`; `FileCache` and `TransformCache`).
- Node's documented built-in diagnostics channels (`net.client.socket`), confirmed by a local probe on Node 22.23.5.

## D9. The real-world replay project (2026-12-19)

**Choice:** `typestack/class-validator`. It is MIT-licensed, uses Jest 29 with ts-jest, is a single package with an npm lockfile, and has no `projects`, `coverageThreshold` or custom reporters, and no network or database. This was checked in the clone's `package.json`, `jest.config.js` and `LICENSE`.

**Size:** its suite is 15 files and about 8 s locally, far below the plan's 2–10 minute target. That is recorded as a gap, not hidden.

**Rejected:**

- `class-transformer`: Jest 26, and a similarly small suite.
- `tsyringe`: Jest 24, yarn, and lint inside its test script.
- `commander.js`: it moved to `node --test`.

**Test command:** the project's `test` script passes `--coverage --verbose`, which CI ONCE cannot preserve, so the replay sets `test-command: npx jest`.

**Method:** one `runOnce` per commit, with `mode: shadow` and `trusted: true` (the push-to-default-branch path). The shadow comparison and the baseline advance are the same run.

**Result:** see PROGRESS.md Phase 9. Details are in `docs/notes/phase-9-realworld.md`.

## D10. `gh ci-once`: a one-command installer as a gh extension (2026-12-19)

**Decision:** ship the installer as a GitHub CLI extension written in plain ESM JavaScript (`gh-ci-once/`), with no dependencies and no build step.

**Why:** `gh extension install <owner>/gh-ci-once` installs straight from a GitHub repo, with no npm account (gate G5 not needed) and no compile step, and `gh` already holds the user's auth for cloning, pushing and opening PRs. Node is already present wherever Jest runs. Plain JS is the one exception to "TypeScript strict", because an extension repo is executed as-is.

**How it edits:** line by line, not by parsing and re-serialising YAML (no YAML library is on the allowed list, and re-serialising would drop the user's comments and formatting). It only replaces a step whose whole `run:` is one known Jest test command (`npm test`, `yarn test`, `pnpm test`, `npx jest` and variants, plus arguments); multi-command blocks are reported, never edited. It never commits to the default branch: changes go to `ci-once/install` and a pull request.

**Distribution:** a `gh` extension must live in a repo named `gh-<name>` with the executable at its root. Until that repo exists (a repo-creation gate), install locally with `cd gh-ci-once && gh extension install .`.

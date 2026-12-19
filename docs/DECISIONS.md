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

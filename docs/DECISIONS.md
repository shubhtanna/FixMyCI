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

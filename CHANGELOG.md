# Changelog

## 1.0.0 (unreleased)

First public release.

- One-line install: `uses: shubhtanna/FixMyCI@v1`. No inputs needed; it detects Jest, your package manager and your test command.
- Starts in `shadow` mode: runs your full suite and reports what it would have reused and whether that would ever have been wrong (escapes). Switch to `mode: enforce` when the receipt shows 0 escapes.
- Per-test-file reuse: a file is reused only when it passed in the baseline and every recorded input (modules loaded, files read, directory listings, snapshots, env keys, runtime) is byte-for-byte unchanged.
- Trust boundary: baselines are written only on a push to the default branch with every test green. Pull requests, merge queues and schedules only read.
- Fail-safe: any internal error, corrupt baseline or unsupported setup runs your full test command, with `fell-back=true` and the reason.
- Real-world test commands: `jest --coverage --verbose`, `--config` paths in any folder, TypeScript and ESM Jest configs (`jest.config.ts`, `.mjs`, `.mts`, `.cts`), env prefixes (`cross-env TZ=UTC jest`) and `node <flags> jest.js`. The command's flags and env are part of the baseline key.
- A receipt in the job summary (and optionally a PR comment) plus a `ci-once-proof` artifact for every reuse.
- Escape hatches: the `ci-once:full` label, `[ci full]` in a commit message, or `mode: full`. `mode: audit` for a nightly full check.
- Mutation audit: 61 breaking mutations, 475 failing tests caught, 0 misses.

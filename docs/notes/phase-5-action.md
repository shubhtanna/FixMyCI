# Phase 5: the GitHub Action layer (notes)

Owner of: `action.yml`, `src/**`, `scripts/build-dist.mjs`, `scripts/tsconfig.dist.json`, `dist/**`,
`.github/workflows/ci.yml`, `.github/workflows/orange.yml`.

## Layout

| File                                | What                                                                                                                                                                                                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.ts`                       | Entry. Reads inputs, detects, reads the event, calls the runner; any throw => fail-safe full run of the test command (`fell-back=true`). If even that cannot launch, `setFailed` with a clear message. Job fails iff tests failed.                         |
| `src/detect.ts`                     | Zero-config (B9): package manager from lockfile, test command from `scripts.test` (else `npm test`), jest-bin (`npx jest` / `yarn jest` / `pnpm jest`), Jest vs Vitest. Vitest => "Vitest not supported yet: running your test command" (C10 later).       |
| `src/event.ts`                      | Modes (`shadow` default, `enforce`, `full`, `audit`), trust (push to the default branch only), force-full (label `ci-once:full`, `[ci full]` in head commit, `mode: full`), sample rate 5% in enforce only, `pull_request_target` refused (fail-safe run). |
| `src/inputs.ts`                     | All inputs optional; `matrix` JSON parse errors become a fall-back reason (A6).                                                                                                                                                                            |
| `src/envinfo.ts`                    | `EnvInfo`: os, arch, node major.minor, Jest major from the project's installed `jest/package.json`, runner image from `ImageOS`/`ImageVersion` (A3), matrix.                                                                                               |
| `src/cache-store.ts`                | `ActionsCacheStore` (rolling key, gzip, 50 MB warning, 200 MB cap, best-effort prune).                                                                                                                                                                     |
| `src/github.ts`                     | Store factory (`CI_ONCE_LOCAL_CACHE_DIR` => runner's `LocalFolderStore`), outputs, job summary, `ci-once-proof` artifact, optional PR comment.                                                                                                             |
| `src/publish.ts`, `src/failsafe.ts` | Pure helpers: outputs map, fallback receipt, comment upsert by marker `<!-- ci-once-receipt -->`, full-run fail-safe.                                                                                                                                      |
| `src/runner-bridge.ts`              | The only file that imports packages/runner and packages/core.                                                                                                                                                                                              |

Trust passed to the runner: `trusted = push to default branch && mode != audit`. The runner decides
whether to save (all green). Shadow mode on a push to main therefore still records, otherwise shadow
would never have a baseline to compare against (B7: push to main always runs everything).

## Decisions (docs read from github/docs source, docs.github.com is unreachable here)

1. **Rolling key (A5).** Cache entries are immutable: "You cannot change the contents of an existing
   cache. Instead, you can create a new cache with a new key." Restore keys match by prefix and "If
   there are multiple partial matches for a restore key, the action returns the most recently created
   cache." So: save `ci-once-v1-<envKey>-<runId>-<attempt>`, restore with restore key
   `ci-once-v1-<envKey>-`. Old entries are pruned via `GET /repos/{owner}/{repo}/actions/caches?key=<prefix>`
   - `DELETE /repos/{owner}/{repo}/actions/caches/{cache_id}` when the token has `actions: write`;
     failure is a debug line, never an error. Unpruned entries are evicted after 7 days unused (10 GB repo default).
     Source: `content/actions/reference/workflows-and-actions/dependency-caching.md`
     (https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching), read 2026-12-19.
2. **Branch scope.** "Workflow runs can restore caches created in either the current branch or the
   default branch ... a workflow run triggered for a pull request ... can also restore caches created in
   the base branch." Caches made by `pull_request` runs are scoped to the merge ref. So PRs read main's
   baseline, and cross-branch reuse beyond that is impossible with the Actions cache (roadmap D16).
   Same source and date. The doc also says only `push`, `workflow_dispatch`, `schedule` (and a few
   others) may write the default branch's cache scope; CI ONCE writes only on `push` anyway.
3. **Cache path** is `$RUNNER_TEMP/ci-once-cache/baseline.json.gz`: identical on save and restore,
   because the cache version hashes the path list, and outside the user's working tree.
4. **Job summary**: `core.summary` writes `GITHUB_STEP_SUMMARY`; each step's summary is capped at
   1 MiB and an overflow only produces an error annotation. Source:
   `content/actions/reference/workflows-and-actions/workflow-commands.md`, read 2026-12-19.
5. **Artifact**: `@actions/artifact` 6.3.1 `new DefaultArtifactClient().uploadArtifact(name, files,
   rootDirectory, { retentionDays })` (from `node_modules/@actions/artifact/lib/internal/client.d.ts`).
   Uploaded only when `ACTIONS_RUNTIME_TOKEN` exists (it does on GitHub runners), name `ci-once-proof`.
6. **`runs.using: node24`** (D3). `branding: icon check-circle (Feather), color orange`.
   Marketplace name uniqueness for "CI ONCE" is a launch-time (G4) check.
7. **Bundling**: `@actions/*` v3+/v6+ are ESM-only. ncc 0.45.1's TypeScript loader crashes with
   TypeScript 7 (`Cannot read properties of undefined (reading 'fileExists')`: TS 7 has no JS API), so
   `scripts/build-dist.mjs` runs `tsc -p scripts/tsconfig.dist.json` into `.dist-build/` (copying
   each `packages/*/package.json` so CJS/ESM types match), then `ncc build .dist-build/src/main.js -o dist
   --source-map --license licenses.txt`. ncc emits ESM plus `dist/package.json` `{"type":"module"}`.
   Verified running `node dist/index.js` on Node 22.23 here (node24 itself not installed here).
8. **Recorder** ships as plain CJS in `dist/recorder/` (only node builtins and each other: verified by
   grep) with its own `package.json` `{"type":"commonjs"}`. `main.ts` passes
   `recorderDir = CI_ONCE_RECORDER_DIR || <dist>/recorder` to `createJestDriver`, and also sets
   `CI_ONCE_RECORDER_DIR` in the runner's processEnv. The runner's `defaultRecorderDir()` only works
   from the source tree.

## Permissions

- `contents: read`: always enough to run (the Actions cache uses the runtime token, not `GITHUB_TOKEN` scopes).
- `actions: write`: optional, only to prune old baseline cache entries and to delete an invalidated baseline.
- `pull-requests: write`: optional, only with `comment: true`. Fork PRs get a read-only token: a warning, never a failure.

## package.json scripts the lead should add

```json
"build:dist": "node scripts/build-dist.mjs",
"test:integration": "node scripts/build-dist.mjs && CI_ONCE_INTEGRATION=1 vitest run src/integration.local.test.ts"
```

`ci.yml` already calls `npm run build:dist`. Also add `.dist-build/` to `.gitignore` (the script
deletes it, but a crashed build can leave it), and exclude `dist/**` and `.dist-build/**` from Biome.

## Integration test

`src/integration.local.test.ts`, skipped unless `CI_ONCE_INTEGRATION=1`. It copies demo/orange to a
temp dir (node_modules symlinked, git init), runs `node dist/index.js` with a simulated GitHub env
(`GITHUB_EVENT_NAME/PATH/REF/SHA/REPOSITORY/WORKSPACE/OUTPUT/STEP_SUMMARY`, `INPUT_*`) and
`CI_ONCE_LOCAL_CACHE_DIR`. Scenario 1: push to main => exit 0, not fell back, baseline saved.
Scenario 2: corrupt the saved baseline, pull_request => exit 0, full run or fell-back, 0 reused.

## Open issues

- `escapes` output and the B7 "suggest enforce" text come from the runner's receipt.
- A6 "missing matrix values": we can only detect an unparsable `matrix` input; a matrix job that does
  not pass `matrix` is not detectable from inside a step (runner OS/arch/node still split the key).
- Vitest (C10) is detect-and-fall-back only.
- The receipt's proof link is appended after upload when the runner's receipt lacks it.

## Integration run (2026-12-19, this machine, Node 22.23)

`CI_ONCE_INTEGRATION=1 npx vitest run src/integration.local.test.ts`: passed in 377 s.

- push to main: exit 0, ran all 60 files (3m 07s), shadow receipt "would reuse 0 of 60, escapes 0", baseline saved to the local folder.
- corrupt baseline + pull_request: exit 0, full run of 60 files (3m 08s), reason "baseline unreadable", `fell-back=false`.
  Note for the runner owner: CLAUDE.md says a corrupt baseline should report `fell-back=true`; the runner
  reports a full run with the reason instead. The job result is correct either way; decide which wording wins.
- Not exercised: the real Actions cache, artifact upload, PR comment, pruning (need GitHub; orange.yml covers them once pushed).

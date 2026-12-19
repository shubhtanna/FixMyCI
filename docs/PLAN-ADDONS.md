# CI ONCE plan add-ons (override PLAN.md v2 where they conflict)

Received from the owner on 2026-12-19, during Phase 1. The original text is first, verbatim, then where each item lands in the phases.

## Original text

> Keep UX simple: user sees only one-line install, a receipt, and one-line flip to enforce.

**A. SAFETY (must)**

1. Negative dependencies: any file added/deleted/renamed under source/test/config roots widens selection (run tests importing from affected dirs, else full run). Hash directory listings. Add fixtures: F11 adding src/config.js shadowing config.ts must not reuse; F12 deleting fixture/renaming test.
2. Env secrets: NEVER store raw env values in baseline/cache. Allowlist TZ, CI, NODE_ENV, LANG. Other keys: salted hash only. Secret-like keys (TOKEN/SECRET/KEY/PASSWORD/AUTH): mark tainted, never reuse.
3. Non-determinism: baseline TTL 7 days, max 20 reuses per file. Detect Date/Math.random/crypto.randomUUID in test+inputs: taint or 24h expiry. Include runner image in envKey if available.
4. Shadow sampling: in auto mode silently re-run random 5% of reused files; mismatch invalidates baseline + forces full run + reports loudly. Nightly audit mismatch also invalidates.
5. Cache: single rolling key per envKey (not per SHA), intern repeated hashes, cap size, report selection overhead, warn if baseline >50MB.
6. Detect and fallback with clear reason (never silent change): workspaces/monorepo linked packages, coverage thresholds, custom Jest flags/projects/reporters we can't preserve, missing matrix values.

**B. TRUST + SIMPLICITY (must)**
7. Shadow mode DEFAULT first 7 days/20 runs: full run, compare, receipt "would reuse X, escapes 0". Suggest enforce only after 0 mismatches. Always full run on push to main.
8. Receipt in job summary + optional PR comment: ran/reused, wall-clock before/after, estimated billed minutes saved WITH rounding (not summed durations), $ saved, escapes, top reason, proof link.
9. Zero-config: auto-detect Jest/Vitest, package manager, base branch, test command. No required inputs, secrets, or account.

**C. VALUE (in order, if time)**
10. Vitest adapter, same core. If short on time, detect + clear fallback.
11. Whole-workflow waste audit, report-only: duplicate push+PR, docs triggering full CI, missing concurrency/timeout/cache, macOS misuse. $/month estimate + copyable snippets, job-level docs-skip so required checks don't hang. Never auto-edit YAML.
12. Budget lite in receipt: $ this run, projected month-end, forecast exhaustion date. Optional budget-minutes input degrades gracefully, never blocks silently.
13. Flaky scoreboard-lite: list flaky files + rerun cost, never reuse flaky pass, retry failed file once. No auto-quarantine.

**D. HONESTY**
14. No first/only claims (Bazel, Datadog, Trunk, Nx, land-action exist). Claim: one line, no account, per-test reuse with proof receipt, shadow-proven, plus waste audit in dollars.
15. Savings: measured wall-clock + billed estimate only. Realistic 25-45% on test-heavy repos.
16. Roadmap only, don't build: hosted cross-branch reuse store (Actions cache is branch-scoped; state this limitation), npx init, Playwright/pytest, Pro pricing.

**E. EXIT CHECKS:** F11/F12 pass; grep proves no raw secret in baseline; fresh install = shadow + escapes 0; receipt matches wall-clock; zero-config install works on Orange.

## Where each item lands

| Item    | Phase   | What changes from v2                                                                                                                                                                                                                                                                                           |
| ------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UX      | 5, 10   | Install is `uses: …@v1` with no `with:`. Enforcing is one line: `mode: enforce` (the user-facing name for v2's `auto`). `test-command` becomes optional and auto-detected.                                                                                                                                     |
| A1      | 2, 3    | Each baseline stores sorted directory listings (hashed) for the source, test and config roots. An added, deleted or renamed file selects every test that loaded anything from that directory; a change at the root or in an unknown place means a full run. New fixtures F11 and F12.                          |
| A2      | 2, 3    | Replaces v2 §6.3 "names and values". Raw values only for `TZ`, `CI`, `NODE_ENV` and `LANG`. Other keys store `sha256(salt + value)`, with the salt kept outside the cache. Secret-like key names taint the file. Exit check: grep the baseline for known secret values.                                        |
| A3      | 2, 3, 5 | `createdAt` TTL of 7 days, and a per-file `reuseCount` capped at 20. The recorder notes calls to `Date`, `Math.random` and `crypto.randomUUID`; such a file's record expires after 24 hours. `envKey` adds the runner image (`ImageOS`, `ImageVersion`) when present.                                          |
| A4      | 4, 5    | In enforce mode, about 5% of the reuse set (at least 1 file) also runs, quietly. A mismatch invalidates the baseline, runs the full suite and shows loudly in the receipt. The same applies to an audit mismatch.                                                                                              |
| A5      | 5       | One rolling baseline per `envKey`, instead of one per commit. The Actions cache can't overwrite a key, so this is implemented as a key prefix plus pruning; see DECISIONS. Repeated hashes are interned, size is capped, selection overhead is reported, and a warning appears above 50 MB.                    |
| A6      | 3, 5    | Workspaces, coverage thresholds, Jest `projects`, custom reporters, unknown Jest flags in the test command, and a matrix without values each trigger a full run with a stated reason.                                                                                                                          |
| B7      | 5       | The default mode is `shadow` until 7 days or 20 shadow runs, whichever comes later, with 0 escapes. The receipt then suggests flipping to enforce. A push to the default branch always runs everything.                                                                                                        |
| B8      | 4, 5    | The receipt goes in the job summary, plus an optional PR comment. It shows: files and tests run and reused; wall-clock time before and after; billed minutes saved, rounded up per job the way GitHub bills; dollars saved at the published per-minute rate; escapes; the top reason; and a link to the proof. |
| B9      | 5       | Auto-detects Jest or Vitest, the package manager, the default branch and the test command. There are no required inputs.                                                                                                                                                                                       |
| C10–C13 | after 8 | Value add-ons, in order, after the MVP cut line. C13 (flaky files) is partly in v2 already: the retry once and never reusing a flaky pass are built in Phase 2–4. The scoreboard comes in this later step.                                                                                                     |
| D14–D16 | 10, 11  | Wording rules for the README, site and pitch. The roadmap must say plainly that the Actions cache is scoped to a branch.                                                                                                                                                                                       |
| E       | 8, 9    | Added to the definition of done.                                                                                                                                                                                                                                                                               |

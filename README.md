# CI ONCE

**Run only the Jest test files a change can affect. Reuse the rest, with proof.**

One line in your workflow. No account, no secrets, no config file.

> Status: pre-release. Every number below comes from a run logged in [`PROGRESS.md`](PROGRESS.md). Numbers not measured yet are marked `TODO`.

## The 30-second version

On a trusted run (a push to your default branch), CI ONCE runs your whole Jest suite and records, for each test file, every input it actually used: the modules it loaded, the files it read, its snapshot, and the environment keys it read.

On the next run, it compares those inputs with your checkout, byte for byte. A test file whose inputs are all unchanged, and which passed last time, is reused. Everything else runs.

```
 trusted push to main                      pull request
 ────────────────────                      ────────────
 run all 60 test files                     hash the recorded inputs again
 record each file's inputs   ──baseline──▶ inputs unchanged + passed  → reuse (with proof)
   modules, fs reads,                      anything changed / new / tainted → run
   snapshots, env keys                     unsure → run
```

When in doubt, it runs the test. It never turns a failure into a pass.

## Install (one line)

```yaml
# before
- run: npm test

# after
- uses: shubhtanna/FixMyCI@v1
```

No `with:` block is needed. CI ONCE detects Jest, your package manager, your test command and your default branch. Test scripts like `jest --coverage --verbose`, `jest --config ./config/jest.config.ts` and `cross-env TZ=UTC jest` work as they are; see [what it can reproduce](docs/LIMITATIONS.md#test-commands-ci-once-can-reproduce). If your `test` script also lints or builds, set `test-command: npx jest` and keep those as separate steps.

For the first 7 days or 20 runs it works in **shadow mode**: it still runs your full suite, and its receipt tells you what it _would_ have reused and whether that would ever have been wrong ("escapes"). Your CI result does not change.

Or let the GitHub CLI do it, in one command:

```bash
gh extension install shubhtanna/gh-ci-once   # once (until that repo exists: cd gh-ci-once && gh extension install .)
gh ci-once init --pr                         # this repo: swap the test step, open a pull request
gh ci-once init --all                        # every Jest repo you can push to: one pull request each
```

It only replaces a step whose `run:` is a plain Jest test command, keeps your comments and formatting, skips repos without Jest, and is safe to rerun (repos that have it, or have an open install PR, are skipped). Add `--dry-run` to see the plan first.

## Turn it on (one line)

Once the receipt shows 0 escapes, add one line:

```yaml
- uses: shubhtanna/FixMyCI@v1
  with:
    mode: enforce
```

Pushes to the default branch always run the full suite, in every mode.

## Full example workflow

```yaml
name: test
on:
  push:
    branches: [main]
  pull_request:
  merge_group:
  schedule:
    - cron: "17 3 * * *" # nightly audit: full run, checks every reuse decision

permissions:
  contents: read
  actions: write # optional: lets CI ONCE prune its old baselines from the Actions cache

concurrency:
  group: test-${{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - uses: shubhtanna/FixMyCI@v1
        with:
          # Optional. Shadow is the default; use enforce once the receipt shows 0 escapes.
          mode: ${{ github.event_name == 'schedule' && 'audit' || 'shadow' }}
```

## Inputs

All inputs are optional.

| Input                 | Default               | Meaning                                                                                                                                                                                                                       |
| --------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`                | `shadow`              | `shadow`: full run, plus a report of what would have been reused. `enforce`: run only what is needed and reuse the rest. `full`: run everything. `audit`: full run that checks every reuse decision (for a nightly schedule). |
| `test-command`        | detected              | Your full test command. Used for full runs and as the fail-safe.                                                                                                                                                              |
| `jest-bin`            | detected              | How to call Jest directly for selective runs.                                                                                                                                                                                 |
| `working-directory`   | `.`                   | Where the project lives.                                                                                                                                                                                                      |
| `extra-global-inputs` | empty                 | Extra glob patterns whose change forces a full run.                                                                                                                                                                           |
| `matrix`              | empty                 | Pass `${{ toJSON(matrix) }}` in matrix jobs, so each leg keeps its own baseline.                                                                                                                                              |
| `comment`             | `false`               | Also post the receipt as a pull request comment.                                                                                                                                                                              |
| `github-token`        | `${{ github.token }}` | Only used for the optional comment.                                                                                                                                                                                           |

## Outputs

| Output                                 | Meaning                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| `mode`                                 | The mode that actually ran.                                                        |
| `test-files-run` / `test-files-reused` | Test files run and reused.                                                         |
| `tests-run` / `tests-reused`           | Individual tests run and reused (reuse happens per file).                          |
| `estimated-minutes-saved`              | An estimate of billed minutes saved (GitHub rounds each job up to a whole minute). |
| `fell-back`                            | `true` if CI ONCE ran your full test command instead of selecting.                 |
| `reason`                               | The top reason for what ran, or why it fell back.                                  |
| `escapes`                              | Shadow and audit: failing tests that selection would have reused. Should be 0.     |

## The receipt

Each run writes a receipt to the job summary (and, with `comment: true`, to the pull request):

```
CI ONCE (shadow)  60 of 60 test files run · would reuse 48 · escapes 0
Wall-clock: TODO(number: measured wall-clock of this run)  ·  enforce estimate: TODO(number)
Estimated billed minutes saved: TODO(number, rounded per job)  ·  about $TODO(number) at the published rate
Top reason: src/feature2/cart.ts changed (12 test files load it)
Proof: download the ci-once-proof artifact to check every reuse
```

When it cannot select safely it says why and runs everything:

```
CI ONCE ran the full suite: no baseline for this OS and Node version yet (first run).
```

## Safety audit

We break the demo app on purpose and check that no failing test would ever have been reused. See [`e2e/`](e2e/) and the results in `e2e/results/mutation-audit.md`.

| Measure                                                       | Result                      |
| ------------------------------------------------------------- | --------------------------- |
| Breaking mutations (each fails at least one test)             | 61                          |
| Failing tests caught                                          | 475                         |
| Misses (a failing test in a file selection would have reused) | **0**                       |
| Average share of test files reused on harmless changes        | 88.0% (31 harmless changes) |

## Savings, honestly

Savings are reported two ways only: the **measured wall-clock** of the run, and an **estimate** of billed minutes (with GitHub's per-job rounding, not a sum of test durations). On test-heavy repositories we expect roughly 25–45% less test time; your repository may differ, and shadow mode shows you your own number before you switch anything on. Measured results: TODO(number: Orange day and real-world replay, PROGRESS.md Phases 7 and 9).

## How it works

[`docs/HOW-IT-WORKS.md`](docs/HOW-IT-WORKS.md): the recorder, fingerprints, the trust boundary, expiry rules and the failure policy.

## Limitations

[`docs/LIMITATIONS.md`](docs/LIMITATIONS.md). In short: Jest only, a single package, Linux GitHub-hosted runners, and the Actions cache is scoped to branches, so a pull request can reuse results from its base branch but not from another pull request. Setups it cannot handle safely (workspaces, coverage thresholds, Jest projects, custom reporters, test commands that do more than run Jest, flags that limit which tests run, Vitest) fall back to a full run and say why.

## Security

[`docs/SECURITY.md`](docs/SECURITY.md). Only a push to the default branch writes a baseline. Environment values are never stored raw. No `pull_request_target`.

## FAQ

**Can it make a red build green?** That is the one thing it must never do. A file is reused only if it passed last time and every recorded input is byte-for-byte the same. Anything it cannot see (child processes, network, reads outside the repo) marks the file as never reusable.

**What if the baseline is old or from another commit?** Fingerprints compare content, not history, so an older baseline is still correct for files whose inputs did not change. Baselines also expire after 7 days.

**What if CI ONCE itself breaks?** It runs your full test command and reports `fell-back=true` with the reason.

**Do I need an account or an API key?** No. Everything stays in your repository's Actions cache and artifacts.

**What about flaky tests?** A failed file is retried once on trusted runs. If it passes on retry it is marked flaky and is not reused until it passes cleanly three times.

## How it compares

Others solve parts of this problem well, and you may already use one:

- **Bazel** and **Nx** cache and skip work across a build graph. They are strongest when you adopt their build model; CI ONCE drops into an existing Jest setup with one line.
- **Datadog** (Test Impact Analysis) and **Trunk** offer test selection and flaky-test tooling as hosted services with an account.
- **land-action** and similar actions skip work in GitHub Actions.

What CI ONCE offers: one line, no account, per-test-file reuse with a proof receipt, proven in shadow mode on your own repository before it changes anything.

## Roadmap (not built)

- A hosted store for reuse across branches and pull requests (today the Actions cache is branch-scoped).
- `npx ci-once init`.
- Vitest, Playwright and pytest.
- Pro pricing.

## License

MIT

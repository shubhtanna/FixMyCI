# How CI ONCE works

Written for engineers who want to know exactly when a test result is reused, and why that is safe. The rule behind every design choice: **when unsure, run the test.**

## 1. The recorder (trusted runs only)

On a trusted full run, CI ONCE runs your Jest suite with a recorder attached. The recorder uses only documented interfaces: a Node preload (`node --require`, passed through `NODE_OPTIONS` so Jest's workers inherit it) and a wrapper around your own Jest test environment. Details and evidence: `docs/DECISIONS.md`, D8.

For each test file it records:

- **Modules loaded.** Every module Jest executes is compiled through `node:vm` (`compileFunction`, `Script`, `SourceTextModule`). The preload hooks those, so a module is recorded whatever supplied its source, including ts-jest's in-memory cache.
- **File reads.** `fs` read, open and readdir calls (sync, callback and promise forms). This covers JSON fixtures read through `fs`, snapshot files and config files.
- **Stack attribution.** A read counts only when project code is on the stack. Reads made purely by a transformer (ts-jest, TypeScript, Babel, SWC, esbuild) while type-checking other files are not attributed to the test; the type-only dependencies they stood for are added back by static widening (section 2).
- **Environment keys.** The test's `process.env` is wrapped in a recording proxy. Keys read by project code are recorded, including keys that were absent. Enumerating the whole environment is recorded too.
- **Taint.** A file is marked tainted, and never reused, if it starts a child process or worker thread, opens a network connection (except to a port a server in the same process listens on, as supertest does), reads a file outside the project root with project code on the stack, or reads a secret-like environment key.

## 2. Static widening

The recorder sees what ran. Static widening adds what the type checker could depend on: CI ONCE follows the static `import` / `export from` / `require` chain of every recorded module and adds those files as inputs too. Adding inputs can only cause extra runs, never a wrong reuse.

## 3. Global inputs

Some files affect every test: `package.json`, the lockfile, Jest and Babel/TypeScript config, setup files, `moduleNameMapper` targets, `patches/`, `.nvmrc` and any `extra-global-inputs` patterns. If any global input changed, everything runs.

## 4. Negative dependencies

A test can depend on a file that does _not_ exist. Adding `src/config.js` next to `src/config.ts` can change what `import "./config"` resolves to. Deleting or renaming a fixture can change what a directory listing returns. So CI ONCE also hashes the sorted entry names of every directory that holds a recorded input or was listed. If a file was added, deleted or renamed in such a directory, the affected test files run (reason: `dir-changed`).

## 5. Fingerprints

A test file's fingerprint is a hash over: the content hash of every input (recorded plus widened), the directory-listing hashes, the recorded environment values (hashed, section 6) and the environment key. Fingerprints compare **content, not history**: a baseline from an older commit is still correct for every file whose inputs are byte-for-byte the same.

The environment key covers OS, CPU architecture, Node version, Jest version, the runner image when known, the matrix values and the baseline schema version. A different environment key means a different baseline.

## 6. Environment values

Raw values are stored only for `TZ`, `CI`, `NODE_ENV` and `LANG`. Every other recorded key is stored as `sha256(salt + "\0" + value)` with a random salt made per baseline; an absent key is hashed as a fixed marker. Keys that look like secrets (`TOKEN`, `SECRET`, `KEY`, `PASSWORD`, `AUTH`) are never stored; the file is tainted instead.

## 7. Expiry

- A baseline older than **7 days** is not used.
- A test file whose code calls `Date`, `Math.random` or `crypto.randomUUID` is treated as nondeterministic: its record expires after **24 hours**.
- One record can be reused at most **20 times** before the file must run again.

## 8. The decision for one test file

A file is reused only if all of these hold: it is in the baseline, it passed there, it is not tainted, not flaky and not expired, the global inputs are unchanged, and its fingerprint matches. Otherwise it runs. The selected files run through a generated Jest config, not a long command line.

## 9. Trust boundary

Baselines are **written** only on a `push` to the default branch, in a mode that runs everything, with every test green. Pull requests (including forks), `merge_group` and scheduled runs only **read** them. CI ONCE never uses `pull_request_target`. See `docs/SECURITY.md`.

## 10. Shadow mode first

A fresh install runs in shadow mode for the first 7 days or 20 runs: the full suite runs, and the receipt reports what would have been reused and how many failing tests that would have hidden ("escapes"). Switch to `mode: enforce` once escapes are 0. Pushes to the default branch always run everything.

## 11. Sampling and audit

In enforce mode, CI ONCE silently re-runs a random 5% of the files it would reuse. If a sampled file fails where it would have been reused, the baseline is thrown away, everything runs, and the receipt says so loudly. A nightly `mode: audit` run does the same for every file.

## 12. Failure policy

Any internal error, a corrupt or unreadable baseline, an unknown schema version, or a setup CI ONCE cannot preserve (workspaces, coverage thresholds, Jest projects, custom reporters, unknown flags) makes it run your full test command. It sets `fell-back=true` and states the reason. It never changes behaviour silently.

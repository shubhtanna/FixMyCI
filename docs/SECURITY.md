# Security

## Threat model

CI ONCE stores baselines (recorded inputs and results) in the GitHub Actions cache and reads them back on later runs. The main risk is a **wrong green**: an attacker making a failing test look reused and passed.

### Cache poisoning

- **Only trusted runs write.** A baseline is saved only on a `push` to the default branch, with every test green. Pull requests (including forks), `merge_group` and scheduled runs only read.
- **No `pull_request_target`.** CI ONCE never runs fork code with write access.
- **A forged baseline cannot claim much.** Reuse requires that every recorded input of a test file is byte-for-byte identical to the checkout. So even a forged baseline can only claim passes for test files whose inputs match a state of the code that someone recorded; changing a file that a test reads still makes the test run.
- **Untrusted JSON is validated.** Baselines are parsed with a strict schema. Anything unknown or malformed causes a full run.

### Secrets in the environment

- Raw values are stored only for `TZ`, `CI`, `NODE_ENV` and `LANG`.
- Every other recorded key is stored as a salted SHA-256 hash, with a random salt per baseline.
- Keys that look like secrets (`TOKEN`, `SECRET`, `KEY`, `PASSWORD`, `AUTH`) are never stored. The test file is tainted and never reused.

**Known limit:** a value that is low-entropy and not secret-named (say `REGION=eu`) could be guessed by someone who can read the cache, because the salt is stored next to the hash. Do not put secrets in environment variables with innocent names; if you must, add the key name to a secret-like pattern.

## Permissions

CI ONCE needs:

```yaml
permissions:
  contents: read
  actions: write # Actions cache and artifacts
```

`pull-requests: write` is needed only if you turn on `comment: true`.

## What CI ONCE does not do

- It does not send your code or results anywhere. There is no account and no hosted service.
- It does not need any secret.

## Reporting a vulnerability

Please open a private security advisory on this repository. TODO(owner: contact address).

# Real-world replay: typestack/class-validator

Ran at 2026-12-19T11:42:16.543Z on Node 22.23.5, Jest 29, local machine with 4 shared cores (timings are indicative).
Baseline commit 6095639: 15 test files, 0 failing, trusted full run 8.6 s.
Each later commit: one runOnce with mode shadow and trusted=true (what a push to the default branch does): a recorded full run, the selection against the parent's baseline, escapes counted, and a new baseline saved when green.

## Summary

- Commits replayed: 30 of 30 (skipped: 0)
- **Misses: 0** (a failing test in a file selection would have reused; must be 0)
- Runner escapes: 0
- Average share of test files enforce mode would reuse: 16.9%
- Commits where selection ran everything (full-run reason): 20
  - 17 × global: package-lock.json
  - 1 × global: .github/workflows/continuous-integration-workflow.yml
  - 1 × global: tsconfig.spec.json
  - 1 × global: package.json
- Total full-run wall-clock (measured, recorded runs): 236.5 s
- Estimated enforce-mode time (estimate: full-run wall-clock × share of baseline file-time selection would run): 204.4 s
- Fallbacks: 0
- Commits with failing tests in the full run: 0

## Per commit

| #   | commit  | subject                                                                         | changed | reinstall | run / reuse / total | failing | misses | fell back | full run | est. selected time | reason                                                        |
| --- | ------- | ------------------------------------------------------------------------------- | ------- | --------- | ------------------- | ------- | ------ | --------- | -------- | ------------------ | ------------------------------------------------------------- |
| 1   | 169caaa | build(deps): bump libphonenumber-js from 1.10.59 to 1.10.60 (#2453)             | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 7.9 s    | 7.9 s (est.)       | global: package-lock.json                                     |
| 2   | c43da04 | build(deps-dev): bump @types/node from 20.12.4 to 20.12.7 (#2460)               | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 8.0 s    | 8.0 s (est.)       | global: package-lock.json                                     |
| 3   | 7073223 | build(deps): bump libphonenumber-js from 1.10.60 to 1.10.61 (#2463)             | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 8.2 s    | 8.2 s (est.)       | global: package-lock.json                                     |
| 4   | 8adaa03 | build(deps-dev): bump @types/node from 20.12.7 to 20.12.8 (#2469)               | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 7.7 s    | 7.7 s (est.)       | global: package-lock.json                                     |
| 5   | ba60be9 | build(deps): bump libphonenumber-js from 1.10.61 to 1.10.62 (#2473)             | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 8.0 s    | 8.0 s (est.)       | global: package-lock.json                                     |
| 6   | b12b00a | build(deps-dev): bump @types/node from 20.12.8 to 20.12.10 (#2475)              | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 8.0 s    | 8.0 s (est.)       | global: package-lock.json                                     |
| 7   | 0e14d0c | build(deps): bump libphonenumber-js from 1.10.62 to 1.11.1 (#2476)              | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 7.8 s    | 7.8 s (est.)       | global: package-lock.json                                     |
| 8   | 63fe9c5 | build(deps-dev): bump braces from 3.0.2 to 3.0.3 (#2490)                        | 1       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 8.0 s    | 8.0 s (est.)       | global: package-lock.json                                     |
| 9   | 721bb5e | docs: update changelog for 0.14.1 (#2542)                                       | 1       | no        | 0 / 15 / 15         | 0       | 0      | no        | 8.2 s    | 0.0 s (est.)       | all reused                                                    |
| 10  | b07bb16 | ci: update codecov (#2556)                                                      | 1       | no        | 15 / 0 / 15         | 0       | 0      | no        | 7.4 s    | 7.4 s (est.)       | global: .github/workflows/continuous-integration-workflow.yml |
| 11  | 0c87beb | fix: pass IsBase64 options correctly (#2549)                                    | 2       | no        | 12 / 3 / 15         | 0       | 0      | no        | 8.2 s    | 8.1 s (est.)       | 12 × changed                                                  |
| 12  | 3bff66f | build: disable Dependabot updates                                               | 1       | no        | 0 / 15 / 15         | 0       | 0      | no        | 7.7 s    | 0.0 s (est.)       | all reused                                                    |
| 13  | 0ea279b | fix: pass arguments correctly to isBase64 (#2574)                               | 1       | no        | 12 / 3 / 15         | 0       | 0      | no        | 7.6 s    | 7.5 s (est.)       | 12 × changed                                                  |
| 14  | 221502c | feat: release v0.14.2 (#2600)                                                   | 3       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 8.6 s    | 8.6 s (est.)       | global: package-lock.json                                     |
| 15  | bcf590b | build: update validator to 13.15.20 (#2638)                                     | 4       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 7.3 s    | 7.3 s (est.)       | global: package-lock.json                                     |
| 16  | 5f2f2de | feat: release 0.14.3 (#2643)                                                    | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 7.5 s    | 7.5 s (est.)       | global: package-lock.json                                     |
| 17  | a9b5602 | docs: update changelog (#2644)                                                  | 1       | no        | 0 / 15 / 15         | 0       | 0      | no        | 7.5 s    | 0.0 s (est.)       | all reused                                                    |
| 18  | fb7b254 | build(deps-dev): bump js-yaml from 3.14.1 to 3.14.2 (#2645)                     | 1       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 7.1 s    | 7.1 s (est.)       | global: package-lock.json                                     |
| 19  | 977d2c7 | build(deps): bump validator from 13.15.20 to 13.15.22 (#2649)                   | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 6.8 s    | 6.8 s (est.)       | global: package-lock.json                                     |
| 20  | 794f148 | chore: release 0.14.4 (#2667)                                                   | 3       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 7.7 s    | 7.7 s (est.)       | global: package-lock.json                                     |
| 21  | 4fcad7b | feat: add `IsISO31661Numeric` decorator for country codes (#2657)               | 4       | no        | 13 / 2 / 15         | 0       | 0      | no        | 7.6 s    | 7.5 s (est.)       | 1 × dir-changed; 12 × changed                                 |
| 22  | 042fb57 | feat: add `validateIf` to validation options (#1579)                            | 6       | no        | 15 / 0 / 15         | 0       | 0      | no        | 8.3 s    | 8.3 s (est.)       | global: tsconfig.spec.json                                    |
| 23  | 35e589d | feat: update UUID validation to support versions 1-8, nil, max, and all (#2647) | 3       | no        | 12 / 3 / 15         | 0       | 0      | no        | 8.1 s    | 7.9 s (est.)       | 12 × changed                                                  |
| 24  | a8b2f6e | chore: bump vulnerable dependencies (#2669)                                     | 1       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 7.9 s    | 7.9 s (est.)       | global: package-lock.json                                     |
| 25  | e0eaa02 | feat: add `isISO6391` decorator for language codes (#2626)                      | 4       | no        | 13 / 2 / 15         | 0       | 0      | no        | 8.8 s    | 8.7 s (est.)       | 1 × dir-changed; 12 × changed                                 |
| 26  | 2c0ff53 | feat(IsIBAN): Add IsIBANOptions as argument for IsIBAN decorator (#2618)        | 1       | no        | 12 / 3 / 15         | 0       | 0      | no        | 8.3 s    | 8.1 s (est.)       | 12 × changed                                                  |
| 27  | dc41588 | fix small grammatical error in README.md (#2596)                                | 1       | no        | 0 / 15 / 15         | 0       | 0      | no        | 7.9 s    | 0.0 s (est.)       | all reused                                                    |
| 28  | 8bc5f96 | chore: release 0.15.0 (#2670)                                                   | 2       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 8.4 s    | 8.4 s (est.)       | global: package-lock.json                                     |
| 29  | 737d2a7 | chore: publish 0.15.0 (#2671)                                                   | 1       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 8.0 s    | 8.0 s (est.)       | global: package.json                                          |
| 30  | 2e1a5c2 | chore: publish 0.15.1 (#2672)                                                   | 3       | yes       | 15 / 0 / 15         | 0       | 0      | no        | 8.3 s    | 8.3 s (est.)       | global: package-lock.json                                     |

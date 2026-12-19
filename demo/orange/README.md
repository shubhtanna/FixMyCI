# Orange: the CI ONCE demo app

A small shop with three features and shared helpers, built to show which tests a change can affect.

| Area           | What it is                                                                 | Test files |
| -------------- | -------------------------------------------------------------------------- | ---------- |
| `src/shared`   | Money formatting and the validation helper                                 | 6          |
| `src/feature1` | Orders: lines, status, discounts, tax, shipping, invoices, refunds, search | 22         |
| `src/feature2` | Cart: items, limits, pricing, coupons, inventory, merging, wishlist        | 20         |
| `src/feature3` | Profile: details, preferences, addresses, privacy, notifications           | 12         |

`shared/money.ts` and `shared/validate.ts` are used by both orders and cart, and never by profile. So a change to either one should select orders and cart tests, and no profile tests.

## The inputs that are easy to miss

- **Snapshot:** `feature1/invoice.snapshot.test.ts` checks against `__snapshots__/invoice.snapshot.test.ts.snap`.
- **JSON fixture read through `fs`:** `feature1/tax.rates.test.ts` reads `feature1/__fixtures__/tax-rates.json`. It is never imported.
- **Environment variable:** `feature2/limits.ts` reads `CART_MAX_ITEMS`, and the default is 50.
- **Network:** `feature3/geo.network.test.ts` calls a public geocoding API. It runs only when `ORANGE_NETWORK_TESTS=1` is set, and is skipped otherwise.

## Why the tests take time

Each test file seeds an in-memory store in `beforeAll` (`test-support/seed.ts`): it generates rows, builds indexes and checksums the tables. That is real CPU work, standing in for seeding a test database; there are no sleeps. `jest.config.cjs` sets `maxWorkers: 1`, as suites that share a database usually do. This also keeps timings comparable between machines.

```bash
npm ci
npm test
```

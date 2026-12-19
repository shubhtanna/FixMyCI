# Mutation audit

Ran 2026-12-19T10:37:07.003Z on Node 22.23.5. Orange: 60 test files.
Selection: packages/runner runOnce (shadow mode) + LocalFolderStore.

| Measure                                                | Result                              |
| ------------------------------------------------------ | ----------------------------------- |
| Breaking mutations                                     | 61 (61 made at least one test fail) |
| Failing tests caught (sum over mutations)              | 475                                 |
| Misses (failing test in a file selection would reuse)  | 0                                   |
| Harmless changes                                       | 31 (failing tests: 0)               |
| Average share of test files reused on harmless changes | 88.0%                               |

## Mutations

| id                          | category        | file                                                     | failing tests | failing files | reused files | misses |
| --------------------------- | --------------- | -------------------------------------------------------- | ------------- | ------------- | ------------ | ------ |
| f1-discount-bulk            | comparison-flip | src/feature1/discount.ts                                 | 2             | 1             | 55           | 0      |
| f1-discount-best            | comparison-flip | src/feature1/discount.ts                                 | 3             | 1             | 55           | 0      |
| f1-shipping-free            | comparison-flip | src/feature1/shipping.ts                                 | 1             | 1             | 56           | 0      |
| f1-shipping-domestic        | comparison-flip | src/feature1/shipping.ts                                 | 4             | 1             | 56           | 0      |
| f1-status-final             | comparison-flip | src/feature1/status.ts                                   | 5             | 1             | 56           | 0      |
| f1-status-empty             | comparison-flip | src/feature1/status.ts                                   | 1             | 1             | 56           | 0      |
| f1-order-merge              | comparison-flip | src/feature1/order.ts                                    | 2             | 1             | 39           | 0      |
| f1-refund-status            | comparison-flip | src/feature1/refunds.ts                                  | 2             | 2             | 57           | 0      |
| f1-search-min               | comparison-flip | src/feature1/search.ts                                   | 2             | 1             | 57           | 0      |
| f1-search-sort              | comparison-flip | src/feature1/search.ts                                   | 1             | 1             | 57           | 0      |
| f2-cart-limit               | comparison-flip | src/feature2/cart.ts                                     | 4             | 3             | 39           | 0      |
| f2-cart-remove              | comparison-flip | src/feature2/cart.ts                                     | 3             | 2             | 39           | 0      |
| f2-coupon-expiry            | comparison-flip | src/feature2/coupons.ts                                  | 12            | 4             | 55           | 0      |
| f2-coupon-null              | comparison-flip | src/feature2/coupons.ts                                  | 4             | 2             | 55           | 0      |
| f2-inventory-short          | comparison-flip | src/feature2/inventory.ts                                | 9             | 3             | 56           | 0      |
| f2-wishlist-toggle          | comparison-flip | src/feature2/wishlist.ts                                 | 2             | 1             | 57           | 0      |
| f2-pricing-plural           | comparison-flip | src/feature2/pricing.ts                                  | 6             | 2             | 52           | 0      |
| f3-address-same             | comparison-flip | src/feature3/address.ts                                  | 3             | 1             | 57           | 0      |
| f3-profile-name             | comparison-flip | src/feature3/profile.ts                                  | 1             | 1             | 54           | 0      |
| f3-quiet-hours              | comparison-flip | src/feature3/notifications.ts                            | 1             | 1             | 57           | 0      |
| f3-prefs-diff               | comparison-flip | src/feature3/preferences.ts                              | 3             | 1             | 55           | 0      |
| f3-postcode-de              | comparison-flip | src/feature3/address.ts                                  | 2             | 1             | 57           | 0      |
| sh-tocents-sign             | shared-return   | src/shared/money.ts                                      | 1             | 1             | 27           | 0      |
| sh-multiply                 | shared-return   | src/shared/money.ts                                      | 32            | 14            | 27           | 0      |
| sh-add-init                 | shared-return   | src/shared/money.ts                                      | 27            | 12            | 27           | 0      |
| sh-percent                  | shared-return   | src/shared/money.ts                                      | 16            | 7             | 27           | 0      |
| sh-allocate-order           | shared-return   | src/shared/money.ts                                      | 4             | 2             | 27           | 0      |
| sh-format-pad               | shared-return   | src/shared/money.ts                                      | 13            | 4             | 27           | 0      |
| sh-format-symbol            | shared-return   | src/shared/money.ts                                      | 9             | 3             | 27           | 0      |
| sh-positive-int             | shared-return   | src/shared/validate.ts                                   | 4             | 4             | 16           | 0      |
| sh-sku-pattern              | shared-return   | src/shared/validate.ts                                   | 1             | 1             | 16           | 0      |
| sh-max-qty                  | shared-return   | src/shared/validate.ts                                   | 5             | 4             | 16           | 0      |
| sh-nonempty-trim            | shared-return   | src/shared/validate.ts                                   | 1             | 1             | 16           | 0      |
| json-de-standard            | json-fixture    | src/feature1/**fixtures**/tax-rates.json                 | 1             | 1             | 58           | 0      |
| json-de-reduced             | json-fixture    | src/feature1/**fixtures**/tax-rates.json                 | 1             | 1             | 58           | 0      |
| json-drop-us                | json-fixture    | src/feature1/**fixtures**/tax-rates.json                 | 2             | 1             | 58           | 0      |
| json-trailing-comma         | json-fixture    | src/feature1/**fixtures**/tax-rates.json                 | 1             | 1             | 58           | 0      |
| json-us-rate                | json-fixture    | src/feature1/**fixtures**/tax-rates.json                 | 1             | 1             | 58           | 0      |
| snap-header                 | snapshot-string | src/feature1/invoice.ts                                  | 2             | 2             | 57           | 0      |
| snap-customer               | snapshot-string | src/feature1/invoice.ts                                  | 1             | 1             | 57           | 0      |
| snap-newline                | snapshot-string | src/feature1/invoice.ts                                  | 1             | 1             | 57           | 0      |
| snap-shipping               | snapshot-string | src/feature1/invoice.ts                                  | 1             | 1             | 57           | 0      |
| snap-file-edit              | snapshot-string | src/feature1/**snapshots**/invoice.snapshot.test.ts.snap | 1             | 1             | 58           | 0      |
| env-default-60              | env-default     | src/feature2/limits.ts                                   | 6             | 3             | 39           | 0      |
| env-default-49              | env-default     | src/feature2/limits.ts                                   | 7             | 3             | 39           | 0      |
| env-zero-ok                 | env-default     | src/feature2/limits.ts                                   | 1             | 1             | 39           | 0      |
| env-empty-string            | env-default     | src/feature2/limits.ts                                   | 44            | 18            | 39           | 0      |
| del-percentOf               | delete-export   | src/shared/money.ts                                      | 11            | 11            | 27           | 0      |
| del-validateSku             | delete-export   | src/shared/validate.ts                                   | 39            | 39            | 16           | 0      |
| del-formatMoney-export      | delete-export   | src/shared/money.ts                                      | 10            | 10            | 27           | 0      |
| del-validateQuantity-export | delete-export   | src/shared/validate.ts                                   | 39            | 39            | 16           | 0      |
| del-itemCount-export        | delete-export   | src/feature1/order.ts                                    | 8             | 8             | 39           | 0      |
| del-maxCartItems-export     | delete-export   | src/feature2/limits.ts                                   | 20            | 20            | 39           | 0      |
| ts-no-stock                 | test-support    | test-support/seed.ts                                     | 14            | 3             | 0            | 0      |
| ts-no-rows                  | test-support    | test-support/seed.ts                                     | 24            | 9             | 0            | 0      |
| ts-bad-sku                  | test-support    | test-support/seed.ts                                     | 18            | 7             | 0            | 0      |
| ts-no-seed                  | test-support    | test-support/suite.ts                                    | 32            | 17            | 0            | 0      |
| test-tax-rate               | test-file       | src/feature1/tax.rates.test.ts                           | 1             | 1             | 58           | 0      |
| test-limit-50               | test-file       | src/feature2/limits.default.test.ts                      | 1             | 1             | 58           | 0      |
| test-initials               | test-file       | src/feature3/profile.name.test.ts                        | 1             | 1             | 58           | 0      |
| test-allocate               | test-file       | src/shared/money.allocate.test.ts                        | 1             | 1             | 58           | 0      |

## Harmless changes

| id                      | file                              | failing tests | reused files |
| ----------------------- | --------------------------------- | ------------- | ------------ |
| h-comment-money         | src/shared/money.ts               | 0             | 27 / 60      |
| h-comment-validate      | src/shared/validate.ts            | 0             | 16 / 60      |
| h-comment-discount      | src/feature1/discount.ts          | 0             | 55 / 60      |
| h-comment-shipping      | src/feature1/shipping.ts          | 0             | 56 / 60      |
| h-comment-status        | src/feature1/status.ts            | 0             | 56 / 60      |
| h-comment-refunds       | src/feature1/refunds.ts           | 0             | 57 / 60      |
| h-comment-search        | src/feature1/search.ts            | 0             | 57 / 60      |
| h-comment-cart          | src/feature2/cart.ts              | 0             | 39 / 60      |
| h-comment-coupons       | src/feature2/coupons.ts           | 0             | 55 / 60      |
| h-comment-inventory     | src/feature2/inventory.ts         | 0             | 56 / 60      |
| h-comment-wishlist      | src/feature2/wishlist.ts          | 0             | 57 / 60      |
| h-comment-address       | src/feature3/address.ts           | 0             | 57 / 60      |
| h-comment-profile       | src/feature3/profile.ts           | 0             | 54 / 60      |
| h-comment-notifications | src/feature3/notifications.ts     | 0             | 57 / 60      |
| h-comment-privacy       | src/feature3/privacy.ts           | 0             | 57 / 60      |
| h-comment-test          | src/feature3/privacy.mask.test.ts | 0             | 58 / 60      |
| h-readme-line           | README.md                         | 0             | 59 / 60      |
| h-readme-typo           | README.md                         | 0             | 59 / 60      |
| h-new-doc               | docs/NOTES.md                     | 0             | 59 / 60      |
| h-new-changelog         | CHANGELOG.md                      | 0             | 59 / 60      |
| h-new-txt               | notes.txt                         | 0             | 59 / 60      |
| h-ws-money              | src/shared/money.ts               | 0             | 27 / 60      |
| h-ws-tax                | src/feature1/tax.ts               | 0             | 57 / 60      |
| h-ws-pricing            | src/feature2/pricing.ts           | 0             | 52 / 60      |
| h-ws-geo                | src/feature3/preferences.ts       | 0             | 55 / 60      |
| h-rename-merge          | src/feature2/merge.ts             | 0             | 57 / 60      |
| h-rename-privacy        | src/feature3/privacy.ts           | 0             | 57 / 60      |
| h-rename-prefs          | src/feature3/preferences.ts       | 0             | 55 / 60      |
| h-unused-profile        | src/feature3/profile.ts           | 0             | 54 / 60      |
| h-unused-address        | src/feature3/address.ts           | 0             | 57 / 60      |
| h-unused-notif          | src/feature3/notifications.ts     | 0             | 57 / 60      |

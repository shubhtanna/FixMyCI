// The Phase 8 mutation list. Every BREAKING mutation must make at least one Orange test fail
// in a full run (mutation-audit.ts checks this and reports any that break nothing). HARMLESS
// changes must keep every test green; they measure how much selection reuses.
// Paths are relative to demo/orange. `find` must occur exactly once in the file.

export type Category =
  | "comparison-flip"
  | "shared-return"
  | "json-fixture"
  | "snapshot-string"
  | "env-default"
  | "delete-export"
  | "test-support"
  | "test-file";

export interface Mutation {
  id: string;
  file: string;
  find: string;
  replace: string;
  description: string;
  category: Category;
}

export interface HarmlessChange {
  id: string;
  file: string;
  /** Edit an existing file. Omit both to create `file` with `create` as its content. */
  find?: string;
  replace?: string;
  create?: string;
  description: string;
}

const m = (
  category: Category,
  id: string,
  file: string,
  find: string,
  replace: string,
  description: string,
): Mutation => ({ id, file, find, replace, description, category });

const F1 = "src/feature1/";
const F2 = "src/feature2/";
const F3 = "src/feature3/";
const SH = "src/shared/";

const PERCENT_OF = `export function percentOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}`;

export const MUTATIONS: Mutation[] = [
  // ---- flip a comparison in a feature file
  m(
    "comparison-flip",
    "f1-discount-bulk",
    `${F1}discount.ts`,
    "itemCount(order) >= discount.minItems",
    "itemCount(order) > discount.minItems",
    "bulk discount needs strictly more items",
  ),
  m(
    "comparison-flip",
    "f1-discount-best",
    `${F1}discount.ts`,
    "Math.max(best, discountAmount(order, d))",
    "Math.min(best, discountAmount(order, d))",
    "best discount picks the smallest",
  ),
  m(
    "comparison-flip",
    "f1-shipping-free",
    `${F1}shipping.ts`,
    "subtotal(order) >= FREE_SHIPPING_THRESHOLD_CENTS",
    "subtotal(order) > FREE_SHIPPING_THRESHOLD_CENTS",
    "free shipping threshold off by one",
  ),
  m(
    "comparison-flip",
    "f1-shipping-domestic",
    `${F1}shipping.ts`,
    'const domestic = country === "US";',
    'const domestic = country !== "US";',
    "domestic check inverted",
  ),
  m(
    "comparison-flip",
    "f1-status-final",
    `${F1}status.ts`,
    "return TRANSITIONS[status].length === 0;",
    "return TRANSITIONS[status].length > 0;",
    "isFinal inverted",
  ),
  m(
    "comparison-flip",
    "f1-status-empty",
    `${F1}status.ts`,
    'to === "placed" && order.lines.length === 0',
    'to === "placed" && order.lines.length < 0',
    "empty orders can be placed",
  ),
  m(
    "comparison-flip",
    "f1-order-merge",
    `${F1}order.ts`,
    "l.sku === line.sku ? { ...l,",
    "l.sku !== line.sku ? { ...l,",
    "same-SKU merge applies to the wrong lines",
  ),
  m(
    "comparison-flip",
    "f1-refund-status",
    `${F1}refunds.ts`,
    'order.status === "paid" || order.status === "delivered"',
    'order.status === "paid" && order.status === "delivered"',
    "nothing is refundable",
  ),
  m(
    "comparison-flip",
    "f1-search-min",
    `${F1}search.ts`,
    "subtotal(o) >= query.minTotalCents",
    "subtotal(o) > query.minTotalCents",
    "min total filter off by one",
  ),
  m(
    "comparison-flip",
    "f1-search-sort",
    `${F1}search.ts`,
    "subtotal(b) - subtotal(a)",
    "subtotal(a) - subtotal(b)",
    "sort order reversed",
  ),
  m(
    "comparison-flip",
    "f2-cart-limit",
    `${F2}cart.ts`,
    "cartQuantity(cart) + item.quantity > maxCartItems()",
    "cartQuantity(cart) + item.quantity >= maxCartItems()",
    "cart limit off by one",
  ),
  m(
    "comparison-flip",
    "f2-cart-remove",
    `${F2}cart.ts`,
    "items: cart.items.filter((i) => i.sku !== sku)",
    "items: cart.items.filter((i) => i.sku === sku)",
    "removeItem keeps only the removed SKU",
  ),
  m(
    "comparison-flip",
    "f2-coupon-expiry",
    `${F2}coupons.ts`,
    "new Date(coupon.expiresAt) <= now",
    "new Date(coupon.expiresAt) > now",
    "valid coupons count as expired",
  ),
  m(
    "comparison-flip",
    "f2-coupon-null",
    `${F2}coupons.ts`,
    "if (cart.couponCode === null) return 0;",
    "if (cart.couponCode !== null) return 0;",
    "coupon discount never applies",
  ),
  m(
    "comparison-flip",
    "f2-inventory-short",
    `${F2}inventory.ts`,
    ".filter((p) => p.wanted > p.available)",
    ".filter((p) => p.wanted < p.available)",
    "stock problems inverted",
  ),
  m(
    "comparison-flip",
    "f2-wishlist-toggle",
    `${F2}wishlist.ts`,
    "list.skus.includes(sku) ? list.skus.filter",
    "!list.skus.includes(sku) ? list.skus.filter",
    "wishlist toggle inverted",
  ),
  m(
    "comparison-flip",
    "f2-pricing-plural",
    `${F2}pricing.ts`,
    'count === 1 ? "" : "s"',
    'count !== 1 ? "" : "s"',
    "plural rule inverted",
  ),
  m(
    "comparison-flip",
    "f3-address-same",
    `${F3}address.ts`,
    "formatAddress(a).toLowerCase() === formatAddress(b).toLowerCase()",
    "formatAddress(a).toLowerCase() !== formatAddress(b).toLowerCase()",
    "sameAddress inverted",
  ),
  m(
    "comparison-flip",
    "f3-profile-name",
    `${F3}profile.ts`,
    "name.length < 2 || name.length > 40",
    "name.length < 1 || name.length > 40",
    "one-letter names accepted",
  ),
  m(
    "comparison-flip",
    "f3-quiet-hours",
    `${F3}notifications.ts`,
    "return hour >= 22 || hour < 7;",
    "return hour > 22 || hour < 7;",
    "quiet hours start an hour late",
  ),
  m(
    "comparison-flip",
    "f3-prefs-diff",
    `${F3}preferences.ts`,
    "filter((k) => a[k] !== b[k])",
    "filter((k) => a[k] === b[k])",
    "diff lists unchanged keys",
  ),
  m(
    "comparison-flip",
    "f3-postcode-de",
    `${F3}address.ts`,
    "DE: /^\\d{5}$/,",
    "DE: /^\\d{4}$/,",
    "German postcodes need 4 digits",
  ),

  // ---- change a return value in a shared helper
  m(
    "shared-return",
    "sh-tocents-sign",
    `${SH}money.ts`,
    "const sign = amount < 0 ? -1 : 1;",
    "const sign = amount < 0 ? 1 : 1;",
    "negative amounts lose their sign",
  ),
  m(
    "shared-return",
    "sh-multiply",
    `${SH}money.ts`,
    "return Math.round(cents * factor);",
    "return Math.round(cents * factor * 1.01);",
    "multiplyMoney adds 1%",
  ),
  m(
    "shared-return",
    "sh-add-init",
    `${SH}money.ts`,
    "return amounts.reduce((sum, a) => sum + a, 0);",
    "return amounts.reduce((sum, a) => sum + a, 1);",
    "addMoney starts at one cent",
  ),
  m(
    "shared-return",
    "sh-percent",
    `${SH}money.ts`,
    "return Math.round((cents * percent) / 100);",
    "return Math.round((cents * percent) / 10);",
    "percentOf is 10x",
  ),
  m(
    "shared-return",
    "sh-allocate-order",
    `${SH}money.ts`,
    "  return parts;\n}",
    "  return parts.reverse();\n}",
    "allocate returns parts reversed",
  ),
  m(
    "shared-return",
    "sh-format-pad",
    `${SH}money.ts`,
    'padStart(2, "0")',
    'padStart(3, "0")',
    "cents padded to 3 digits",
  ),
  m(
    "shared-return",
    "sh-format-symbol",
    `${SH}money.ts`,
    'USD: "$"',
    'USD: "US$"',
    "dollar symbol changed",
  ),
  m(
    "shared-return",
    "sh-positive-int",
    `${SH}validate.ts`,
    "!Number.isInteger(value) || value <= 0",
    "!Number.isInteger(value) || value < 0",
    "zero counts as positive",
  ),
  m(
    "shared-return",
    "sh-sku-pattern",
    `${SH}validate.ts`,
    "/^[A-Z]{3}-\\d{4}$/",
    "/^[A-Za-z]{3}-\\d{4}$/",
    "lowercase SKUs accepted",
  ),
  m(
    "shared-return",
    "sh-max-qty",
    `${SH}validate.ts`,
    "MAX_LINE_QUANTITY = 99",
    "MAX_LINE_QUANTITY = 100",
    "line quantity cap raised",
  ),
  m(
    "shared-return",
    "sh-nonempty-trim",
    `${SH}validate.ts`,
    "  return value.trim();\n}",
    "  return value;\n}",
    "requireNonEmpty no longer trims",
  ),

  // ---- corrupt the JSON fixture (read through fs, never imported)
  m(
    "json-fixture",
    "json-de-standard",
    `${F1}__fixtures__/tax-rates.json`,
    '"DE": { "standard": 19, "reduced": 7 }',
    '"DE": { "standard": 16, "reduced": 7 }',
    "German standard rate changed",
  ),
  m(
    "json-fixture",
    "json-de-reduced",
    `${F1}__fixtures__/tax-rates.json`,
    '"standard": 19, "reduced": 7',
    '"standard": 19, "reduced": 9',
    "German reduced rate changed",
  ),
  m(
    "json-fixture",
    "json-drop-us",
    `${F1}__fixtures__/tax-rates.json`,
    '  "US": { "standard": 7, "reduced": 0 },\n',
    "",
    "US entry deleted",
  ),
  m(
    "json-fixture",
    "json-trailing-comma",
    `${F1}__fixtures__/tax-rates.json`,
    '"GB": { "standard": 20, "reduced": 5 }\n',
    '"GB": { "standard": 20, "reduced": 5 },\n',
    "invalid JSON (trailing comma)",
  ),
  m(
    "json-fixture",
    "json-us-rate",
    `${F1}__fixtures__/tax-rates.json`,
    '"US": { "standard": 7,',
    '"US": { "standard": 8,',
    "US rate changed",
  ),

  // ---- change a snapshot-affecting string
  m(
    "snapshot-string",
    "snap-header",
    `${F1}invoice.ts`,
    "`INVOICE ${order.id}`",
    "`Invoice ${order.id}`",
    "invoice header case",
  ),
  m(
    "snapshot-string",
    "snap-customer",
    `${F1}invoice.ts`,
    "`Customer: ${order.customerId}`",
    "`Client: ${order.customerId}`",
    "customer label renamed",
  ),
  m(
    "snapshot-string",
    "snap-newline",
    `${F1}invoice.ts`,
    '].join("\\n");',
    '].join("\\r\\n");',
    "CRLF line endings",
  ),
  m(
    "snapshot-string",
    "snap-shipping",
    `${F1}invoice.ts`,
    "`Shipping: ${",
    "`Delivery: ${",
    "shipping label renamed",
  ),
  m(
    "snapshot-string",
    "snap-file-edit",
    `${F1}__snapshots__/invoice.snapshot.test.ts.snap`,
    "Total: $36.00",
    "Total: $36.01",
    "stored snapshot edited",
  ),

  // ---- change the env-var default
  m(
    "env-default",
    "env-default-60",
    `${F2}limits.ts`,
    "const DEFAULT_MAX_CART_ITEMS = 50;",
    "const DEFAULT_MAX_CART_ITEMS = 60;",
    "default cart limit 60",
  ),
  m(
    "env-default",
    "env-default-49",
    `${F2}limits.ts`,
    "const DEFAULT_MAX_CART_ITEMS = 50;",
    "const DEFAULT_MAX_CART_ITEMS = 49;",
    "default cart limit 49",
  ),
  m(
    "env-default",
    "env-zero-ok",
    `${F2}limits.ts`,
    "Number.isInteger(parsed) && parsed > 0",
    "Number.isInteger(parsed) && parsed >= 0",
    "CART_MAX_ITEMS=0 accepted",
  ),
  m(
    "env-default",
    "env-empty-string",
    `${F2}limits.ts`,
    'if (raw === undefined || raw === "") return DEFAULT_MAX_CART_ITEMS;',
    "if (raw === undefined) return 0;",
    "unset env returns 0",
  ),

  // ---- delete an exported function used by another feature
  m(
    "delete-export",
    "del-percentOf",
    `${SH}money.ts`,
    PERCENT_OF,
    "",
    "percentOf removed (feature1 discount/tax, feature2 coupons)",
  ),
  m(
    "delete-export",
    "del-validateSku",
    `${SH}validate.ts`,
    'export function validateSku(sku: string): string {\n  if (!SKU_PATTERN.test(sku)) throw new ValidationError("sku", `invalid SKU "${sku}"`);\n  return sku;\n}',
    "",
    "validateSku removed (feature1 orders, feature2 cart and wishlist)",
  ),
  m(
    "delete-export",
    "del-formatMoney-export",
    `${SH}money.ts`,
    "export function formatMoney(",
    "function formatMoney(",
    "formatMoney no longer exported (invoice, pricing)",
  ),
  m(
    "delete-export",
    "del-validateQuantity-export",
    `${SH}validate.ts`,
    "export function validateQuantity(",
    "function validateQuantity(",
    "validateQuantity no longer exported (orders, cart)",
  ),
  m(
    "delete-export",
    "del-itemCount-export",
    `${F1}order.ts`,
    "export function itemCount(",
    "function itemCount(",
    "itemCount no longer exported (discount, shipping)",
  ),
  m(
    "delete-export",
    "del-maxCartItems-export",
    `${F2}limits.ts`,
    "export function maxCartItems(",
    "function maxCartItems(",
    "maxCartItems no longer exported (cart)",
  ),

  // ---- the shared test support
  m(
    "test-support",
    "ts-no-stock",
    "test-support/seed.ts",
    "filter((p) => p.stock > 0)",
    "filter((p) => p.stock > 100000)",
    "pickProduct finds nothing in stock",
  ),
  m(
    "test-support",
    "ts-no-rows",
    "test-support/seed.ts",
    "export const SEED_ROWS = 6000;",
    "export const SEED_ROWS = 0;",
    "the store seeds no rows",
  ),
  m(
    "test-support",
    "ts-bad-sku",
    "test-support/seed.ts",
    'padStart(4, "0")',
    'padStart(5, "0")',
    "seeded SKUs no longer valid",
  ),
  m(
    "test-support",
    "ts-no-seed",
    "test-support/suite.ts",
    "store = seedStore(seed);",
    "store = undefined;",
    "beforeAll no longer seeds",
  ),

  // ---- the test files themselves
  m(
    "test-file",
    "test-tax-rate",
    `${F1}tax.rates.test.ts`,
    'expect(taxRate(table, "US")).toBe(7)',
    'expect(taxRate(table, "US")).toBe(6)',
    "wrong expectation in a fixture test",
  ),
  m(
    "test-file",
    "test-limit-50",
    `${F2}limits.default.test.ts`,
    'it("is 50", () => expect(maxCartItems()).toBe(50));',
    'it("is 50", () => expect(maxCartItems()).toBe(51));',
    "wrong expectation in the env default test",
  ),
  m(
    "test-file",
    "test-initials",
    `${F3}profile.name.test.ts`,
    '"ada lovelace", now))).toBe("AL")',
    '"ada lovelace", now))).toBe("AD")',
    "wrong expectation in a feature3 test",
  ),
  m(
    "test-file",
    "test-allocate",
    `${SH}money.allocate.test.ts`,
    "toEqual([34, 33, 33])",
    "toEqual([33, 33, 34])",
    "wrong expectation in a shared test",
  ),
];

const note = (id: string, file: string, find: string, description: string): HarmlessChange => ({
  id,
  file,
  find,
  replace: `${find}\n// ci-once audit: harmless note ${id}`,
  description,
});

export const HARMLESS: HarmlessChange[] = [
  // Comments appended after a known line: the file's bytes change, its behaviour does not.
  note(
    "h-comment-money",
    `${SH}money.ts`,
    'export type Currency = "USD" | "EUR" | "INR";',
    "comment in a shared helper",
  ),
  note(
    "h-comment-validate",
    `${SH}validate.ts`,
    "const SKU_PATTERN = /^[A-Z]{3}-\\d{4}$/;",
    "comment in a shared helper",
  ),
  note(
    "h-comment-discount",
    `${F1}discount.ts`,
    'import { itemCount, type Order, subtotal } from "./order";',
    "comment in feature1",
  ),
  note(
    "h-comment-shipping",
    `${F1}shipping.ts`,
    "export const FREE_SHIPPING_THRESHOLD_CENTS = 5000;",
    "comment in feature1",
  ),
  note(
    "h-comment-status",
    `${F1}status.ts`,
    'import type { Order, OrderStatus } from "./order";',
    "comment in feature1",
  ),
  note(
    "h-comment-refunds",
    `${F1}refunds.ts`,
    'import { lineTotal, type Order } from "./order";',
    "comment in feature1",
  ),
  note(
    "h-comment-search",
    `${F1}search.ts`,
    'import { type Order, type OrderStatus, subtotal } from "./order";',
    "comment in feature1",
  ),
  note(
    "h-comment-cart",
    `${F2}cart.ts`,
    'import { maxCartItems } from "./limits";',
    "comment in feature2",
  ),
  note(
    "h-comment-coupons",
    `${F2}coupons.ts`,
    'import { cartSubtotal } from "./pricing";',
    "comment in feature2",
  ),
  note(
    "h-comment-inventory",
    `${F2}inventory.ts`,
    "export type StockLevels = Map<string, number>;",
    "comment in feature2",
  ),
  note(
    "h-comment-wishlist",
    `${F2}wishlist.ts`,
    'import { addItem, type Cart } from "./cart";',
    "comment in feature2",
  ),
  note("h-comment-address", `${F3}address.ts`, "  country: string;\n}", "comment in feature3"),
  note(
    "h-comment-profile",
    `${F3}profile.ts`,
    "const EMAIL = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;",
    "comment in feature3",
  ),
  note(
    "h-comment-notifications",
    `${F3}notifications.ts`,
    'export type Topic = "orders" | "marketing" | "security";',
    "comment in feature3",
  ),
  note(
    "h-comment-privacy",
    `${F3}privacy.ts`,
    'import type { Profile } from "./profile";',
    "comment in feature3",
  ),
  note(
    "h-comment-test",
    `${F3}privacy.mask.test.ts`,
    'import { useStore } from "../../test-support/suite";',
    "comment in one test file",
  ),
  // Docs and unrelated files.
  {
    id: "h-readme-line",
    file: "README.md",
    find: "# Orange: the CI ONCE demo app",
    replace: "# Orange: the CI ONCE demo app\n\nAudit note: this line changes nothing.",
    description: "README edit",
  },
  {
    id: "h-readme-typo",
    file: "README.md",
    find: "built to show which tests",
    replace: "built to show exactly which tests",
    description: "README wording",
  },
  {
    id: "h-new-doc",
    file: "docs/NOTES.md",
    create: "# Notes\n\nAn unrelated doc file.\n",
    description: "new doc outside src",
  },
  {
    id: "h-new-changelog",
    file: "CHANGELOG.md",
    create: "# Changelog\n\n- nothing yet\n",
    description: "new changelog at the root",
  },
  {
    id: "h-new-txt",
    file: "notes.txt",
    create: "plain text\n",
    description: "new text file at the root",
  },
  // Whitespace.
  {
    id: "h-ws-money",
    file: `${SH}money.ts`,
    find: "export function addMoney(",
    replace: "\nexport function addMoney(",
    description: "blank line in a shared helper",
  },
  {
    id: "h-ws-tax",
    file: `${F1}tax.ts`,
    find: "export function taxFor(",
    replace: "\n\nexport function taxFor(",
    description: "blank lines in feature1",
  },
  {
    id: "h-ws-pricing",
    file: `${F2}pricing.ts`,
    find: "export function priceSummary(",
    replace: "\nexport function priceSummary(",
    description: "blank line in feature2",
  },
  {
    id: "h-ws-geo",
    file: `${F3}preferences.ts`,
    find: "export function diffPreferences(",
    replace: "\n\nexport function diffPreferences(",
    description: "blank lines in feature3",
  },
  // Local renames.
  {
    id: "h-rename-merge",
    file: `${F2}merge.ts`,
    find: "for (const item of guest.items) merged = addItem(merged, item);",
    replace: "for (const guestItem of guest.items) merged = addItem(merged, guestItem);",
    description: "local variable renamed in feature2",
  },
  {
    id: "h-rename-privacy",
    file: `${F3}privacy.ts`,
    find: "const visible = user.slice(0, 1);\n  return `${visible}",
    replace: "const shown = user.slice(0, 1);\n  return `${shown}",
    description: "local variable renamed in feature3",
  },
  {
    id: "h-rename-prefs",
    file: `${F3}preferences.ts`,
    find: "const next = { ...current, ...patch };\n  if (!['en', 'de', 'hi', 'fr'].includes(next.language))".replace(
      /'/g,
      '"',
    ),
    replace:
      'const merged = { ...current, ...patch };\n  const next = merged;\n  if (!["en", "de", "hi", "fr"].includes(next.language))',
    description: "local alias in feature3",
  },
  // Unused exports in feature3.
  {
    id: "h-unused-profile",
    file: `${F3}profile.ts`,
    find: "export interface Profile {",
    replace: "export const PROFILE_SCHEMA_VERSION = 1;\n\nexport interface Profile {",
    description: "unused exported constant in feature3",
  },
  {
    id: "h-unused-address",
    file: `${F3}address.ts`,
    find: "export interface Address {",
    replace: "export const SUPPORTED_POSTCODE_COUNTRIES = 4;\n\nexport interface Address {",
    description: "unused exported constant in feature3",
  },
  {
    id: "h-unused-notif",
    file: `${F3}notifications.ts`,
    find: 'export type Channel = "email" | "push" | "sms";',
    replace: 'export type Channel = "email" | "push" | "sms";\nexport const QUIET_START_HOUR = 22;',
    description: "unused exported constant in feature3",
  },
];

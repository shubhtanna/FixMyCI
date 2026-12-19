import { createHash } from "node:crypto";

// A deterministic in-memory "database" that every suite seeds in beforeAll. Building it is
// real work (generating rows, building indexes, checksumming each table), which is where
// Orange's per-file setup cost comes from. There are no sleeps anywhere.

export interface Product {
  sku: string;
  name: string;
  priceCents: number;
  stock: number;
  category: string;
}

export interface Customer {
  id: string;
  email: string;
  name: string;
  country: string;
}

export interface Store {
  products: Product[];
  customers: Customer[];
  bySku: Map<string, Product>;
  byCategory: Map<string, Product[]>;
  checksum: string;
}

const CATEGORIES = ["fruit", "juice", "snacks", "kitchen", "garden"];
const COUNTRIES = ["US", "DE", "IN", "FR", "GB"];
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tuned so one seeding takes about 2.5 s on a GitHub-hosted runner core.
export const SEED_ROWS = 6000;
// ORANGE_INTEGRITY_ROUNDS lets the mutation audit (e2e/mutation-audit.ts) run the suite fast.
// It changes setup time only, never which tests pass. The recorder sees this read like any
// other: ORANGE_INTEGRITY_ROUNDS becomes a recorded env input of every test file, so a
// baseline made with one value is not reused under another.
const roundsOverride = Number(process.env.ORANGE_INTEGRITY_ROUNDS);
export const INTEGRITY_ROUNDS =
  Number.isInteger(roundsOverride) && roundsOverride > 0 ? roundsOverride : 700;

export function seedStore(seed = 1): Store {
  const rand = rng(seed);
  const products: Product[] = [];
  for (let i = 0; i < SEED_ROWS; i++) {
    const prefix = Array.from({ length: 3 }, () => LETTERS[Math.floor(rand() * 26)]).join("");
    products.push({
      sku: `${prefix}-${String(i % 10000).padStart(4, "0")}`,
      name: `Product ${i}`,
      priceCents: 50 + Math.floor(rand() * 20000),
      stock: Math.floor(rand() * 500),
      category: CATEGORIES[i % CATEGORIES.length] as string,
    });
  }
  const customers: Customer[] = [];
  for (let i = 0; i < SEED_ROWS / 4; i++) {
    customers.push({
      id: `cus_${i}`,
      email: `customer${i}@orange.test`,
      name: `Customer ${i}`,
      country: COUNTRIES[Math.floor(rand() * COUNTRIES.length)] as string,
    });
  }

  const bySku = new Map(products.map((p) => [p.sku, p]));
  const byCategory = new Map<string, Product[]>();
  for (const p of products) {
    const list = byCategory.get(p.category) ?? [];
    list.push(p);
    byCategory.set(p.category, list);
  }
  for (const list of byCategory.values()) list.sort((a, b) => a.priceCents - b.priceCents);

  // Integrity pass: checksum every row repeatedly, as a migration verifier would.
  let digest = "";
  for (let round = 0; round < INTEGRITY_ROUNDS; round++) {
    const h = createHash("sha256");
    h.update(digest);
    for (const p of products) h.update(JSON.stringify(p));
    for (const c of customers) h.update(JSON.stringify(c));
    digest = h.digest("hex");
  }

  return { products, customers, bySku, byCategory, checksum: digest };
}

/** The first in-stock product of a category, for suites that need a realistic item. */
export function pickProduct(store: Store, category: string, index = 0): Product {
  const list = (store.byCategory.get(category) ?? []).filter((p) => p.stock > 0);
  const product = list[index % list.length];
  if (!product) throw new Error(`no stocked product in ${category}`);
  return product;
}

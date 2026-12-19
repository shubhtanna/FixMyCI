import { percentOf } from "../shared/money";

export interface TaxTable {
  [country: string]: { standard: number; reduced: number };
}

export function taxRate(table: TaxTable, country: string, reduced = false): number {
  const entry = table[country];
  if (!entry) throw new Error(`no tax rate for ${country}`);
  return reduced ? entry.reduced : entry.standard;
}

export function taxFor(cents: number, table: TaxTable, country: string, reduced = false): number {
  return percentOf(cents, taxRate(table, country, reduced));
}

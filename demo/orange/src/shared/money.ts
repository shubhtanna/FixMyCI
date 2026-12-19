export type Currency = "USD" | "EUR" | "INR";

const SYMBOLS: Record<Currency, string> = { USD: "$", EUR: "€", INR: "₹" };

/** Converts a decimal amount to integer cents, rounding half away from zero. */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) throw new RangeError(`not a finite amount: ${amount}`);
  const sign = amount < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(amount) * 100);
}

export function formatMoney(cents: number, currency: Currency = "USD"): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}${SYMBOLS[currency]}${whole}.${frac}`;
}

export function addMoney(...amounts: number[]): number {
  return amounts.reduce((sum, a) => sum + a, 0);
}

export function multiplyMoney(cents: number, factor: number): number {
  return Math.round(cents * factor);
}

/** Splits cents across ratios so the parts always add back up to the total. */
export function allocate(cents: number, ratios: number[]): number[] {
  const totalRatio = ratios.reduce((s, r) => s + r, 0);
  if (totalRatio <= 0) throw new RangeError("ratios must sum to more than zero");
  const parts = ratios.map((r) => Math.floor((cents * r) / totalRatio));
  let remainder = cents - parts.reduce((s, p) => s + p, 0);
  for (let i = 0; remainder > 0; i = (i + 1) % parts.length, remainder--) {
    parts[i] = (parts[i] ?? 0) + 1;
  }
  return parts;
}

export function percentOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}

export interface Address {
  line1: string;
  city: string;
  postcode: string;
  country: string;
}

const POSTCODES: Record<string, RegExp> = {
  US: /^\d{5}(-\d{4})?$/,
  DE: /^\d{5}$/,
  IN: /^\d{6}$/,
  GB: /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i,
};

export function validatePostcode(country: string, postcode: string): boolean {
  const pattern = POSTCODES[country];
  return pattern ? pattern.test(postcode.trim()) : postcode.trim().length > 0;
}

export function formatAddress(a: Address): string {
  return [a.line1.trim(), `${a.postcode.trim().toUpperCase()} ${a.city.trim()}`, a.country].join(
    "\n",
  );
}

export function sameAddress(a: Address, b: Address): boolean {
  return formatAddress(a).toLowerCase() === formatAddress(b).toLowerCase();
}

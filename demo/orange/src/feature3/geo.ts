export interface GeoResult {
  country: string;
}

/** Looks up a postcode with a public geocoding service. Used by the live network test. */
export async function lookupPostcode(country: string, postcode: string): Promise<GeoResult> {
  const res = await fetch(
    `https://api.zippopotam.us/${country.toLowerCase()}/${encodeURIComponent(postcode)}`,
  );
  if (!res.ok) throw new Error(`lookup failed: ${res.status}`);
  const body = (await res.json()) as { "country abbreviation": string };
  return { country: body["country abbreviation"] };
}

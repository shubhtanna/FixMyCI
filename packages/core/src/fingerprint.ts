import { canonicalJson, sha256 } from "./hash.js";

export interface FingerprintParts {
  testFileHash: string;
  inputs: Record<string, string>;
  listedDirs: Record<string, string>;
  envKeys: Record<string, string>;
  envKey: string;
}

function sorted(map: Record<string, string>): [string, string][] {
  return Object.entries(map).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** PLAN 6.6 plus listed directories (A1). Arrays of pairs keep the order explicit. */
export function fingerprint(p: FingerprintParts): string {
  return sha256(
    canonicalJson({
      testFileHash: p.testFileHash,
      inputs: sorted(p.inputs),
      listedDirs: sorted(p.listedDirs),
      envKeys: sorted(p.envKeys),
      envKey: p.envKey,
    }),
  );
}

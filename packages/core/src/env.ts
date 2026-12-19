import { isSecretLikeEnvKey } from "../../jest-recorder/src/classify.js";
import type { EnvInfo } from "./contract.js";
import { canonicalJson, sha256 } from "./hash.js";

export { isSecretLikeEnvKey };

/** Keys whose values are harmless and useful to show raw (A2). */
export const RAW_ENV_KEYS: ReadonlySet<string> = new Set(["TZ", "CI", "NODE_ENV", "LANG"]);
export const UNSET = "\u0000unset";

export function computeEnvKey(env: EnvInfo, schemaMajor: number): string {
  return sha256(canonicalJson({ env, schemaMajor }));
}

/**
 * The stored form of one env value. Never raw except for RAW_ENV_KEYS; secret-like keys
 * must never reach here (the caller taints instead), but guard anyway by returning null.
 */
export function recordEnvValue(
  key: string,
  value: string | undefined,
  salt: string,
): string | null {
  if (isSecretLikeEnvKey(key)) return null;
  const v = value === undefined ? UNSET : value;
  if (RAW_ENV_KEYS.has(key)) return v;
  return `sha256:${sha256(`${salt}\0${v}`)}`;
}

export interface EnvRecording {
  envKeys: Record<string, string>;
  taint: string | null;
}

export function recordEnv(
  keys: string[],
  enumerated: boolean,
  processEnv: Record<string, string | undefined>,
  salt: string,
): EnvRecording {
  const envKeys: Record<string, string> = {};
  const secrets: string[] = [];
  for (const key of [...new Set(keys)].sort()) {
    const stored = recordEnvValue(key, processEnv[key], salt);
    if (stored === null) secrets.push(key);
    else envKeys[key] = stored;
  }
  let taint: string | null = null;
  if (secrets.length > 0) taint = `secret-env: reads ${secrets.join(", ")}`;
  else if (enumerated) taint = "enumerated process.env";
  return { envKeys, taint };
}

/** Keys whose current value no longer matches the recording. */
export function changedEnvKeys(
  recorded: Record<string, string>,
  processEnv: Record<string, string | undefined>,
  salt: string,
): string[] {
  return Object.keys(recorded)
    .filter((k) => recordEnvValue(k, processEnv[k], salt) !== recorded[k])
    .sort();
}

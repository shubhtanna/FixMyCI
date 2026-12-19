import { createHash } from "node:crypto";

export function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/** JSON with object keys sorted at every level, so equal values always hash the same. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

/** Extensions Node or Jest can resolve a bare specifier to (A1 negative dependencies). */
export const MODULE_EXT = /\.(?:[cm]?[jt]sx?|json|node)$/;

/** Paths CI ONCE never treats as inputs: dependencies, git internals and its own work dir. */
export function isIgnoredPath(rel: string): boolean {
  return rel
    .split("/")
    .some((seg) => seg === "node_modules" || seg === ".git" || seg === ".ci-once");
}

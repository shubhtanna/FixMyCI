import * as path from "node:path";
import { isIgnoredPath } from "./hash.js";

// Files a Jest config points at (PLAN 6.4). Accepts either a plain config object or the
// output of `jest --showConfig` ({ configs: [...], globalConfig }), whose paths are absolute.

const SINGLE = ["globalSetup", "globalTeardown", "testEnvironment", "snapshotResolver", "resolver"];
const LISTS = ["setupFiles", "setupFilesAfterEnv", "snapshotSerializers"];

function collect(cfg: Record<string, unknown>, out: string[]): void {
  for (const k of SINGLE) if (typeof cfg[k] === "string") out.push(cfg[k] as string);
  for (const k of LISTS) {
    const v = cfg[k];
    if (Array.isArray(v)) for (const x of v) if (typeof x === "string") out.push(x);
  }
  const mapper = cfg.moduleNameMapper;
  const pairs: unknown[] = Array.isArray(mapper)
    ? mapper.map((p) => (Array.isArray(p) ? p[1] : undefined))
    : mapper && typeof mapper === "object"
      ? Object.values(mapper)
      : [];
  for (const t of pairs) {
    for (const x of Array.isArray(t) ? t : [t]) if (typeof x === "string") out.push(x);
  }
  const transform = cfg.transform;
  if (Array.isArray(transform)) {
    for (const p of transform) if (Array.isArray(p) && typeof p[1] === "string") out.push(p[1]);
  } else if (transform && typeof transform === "object") {
    for (const v of Object.values(transform)) {
      if (typeof v === "string") out.push(v);
      else if (Array.isArray(v) && typeof v[0] === "string") out.push(v[0]);
    }
  }
}

/**
 * Repo-relative paths of files inside `root` referenced by the config. Templates with
 * capture groups ($1) cannot be resolved statically; their directory is added instead so a
 * change in any possible target still counts (conservative).
 */
export function jestConfigReferencedFiles(
  config: unknown,
  root: string,
  isFile: (rel: string) => boolean,
): string[] {
  if (!config || typeof config !== "object") return [];
  const c = config as Record<string, unknown>;
  const raw: string[] = [];
  if (Array.isArray(c.configs)) {
    for (const x of c.configs)
      if (x && typeof x === "object") collect(x as Record<string, unknown>, raw);
  } else collect(c, raw);
  // Jest resolves `<rootDir>` and relative paths against the config's rootDir, which differs
  // from the project root when the config lives in a subfolder.
  const base = typeof c.rootDir === "string" && path.isAbsolute(c.rootDir) ? c.rootDir : root;
  const found = new Set<string>();
  for (const r of raw) {
    let p = r.replace(/<rootDir>/g, base);
    if (!path.isAbsolute(p)) {
      if (!p.startsWith(".")) continue; // a package name: covered by the lockfile
      p = path.resolve(base, p);
    }
    const rel = path.relative(root, p).split(path.sep).join("/");
    if (rel.startsWith("..") || path.isAbsolute(rel) || isIgnoredPath(rel)) continue;
    if (rel.includes("$")) {
      const dir = path.posix.dirname(rel.slice(0, rel.indexOf("$")) + "x");
      found.add(`${dir === "." ? "" : `${dir}/`}**`);
      continue;
    }
    if (isFile(rel)) found.add(rel);
  }
  return [...found].sort();
}

import * as fs from "node:fs";
import * as path from "node:path";

// Static import widening. The recorder sees every module that ran, but not type-only imports:
// TypeScript erases them, yet ts-jest type-checks against them, so a change there can fail a
// test. Following each recorded file's import statements (including `import type`) closes
// that gap. Over-approximating is safe: an extra input only means an extra run.

const SPECIFIER_PATTERNS = [
  // import x from "y"; import type { T } from "y"; export * from "y"; export { a } from "y"
  /\b(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?["']([^"'\n]+)["']/g,
  // require("y"), import("y"), jest.mock("y"), jest.requireActual("y")
  /\b(?:require|import|jest\.(?:mock|unmock|doMock|requireActual|requireMock|createMockFromModule))\s*\(\s*["']([^"'\n]+)["']/g,
];

export function importSpecifiers(source: string): string[] {
  const found = new Set<string>();
  for (const re of SPECIFIER_PATTERNS) {
    for (const m of source.matchAll(re)) if (m[1]) found.add(m[1]);
  }
  return [...found];
}

const EXTENSIONS = [".ts", ".tsx", ".d.ts", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".json"];
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|json)$/;

export interface FileSystem {
  isFile(p: string): boolean;
  read(p: string): string;
}

export const nodeFs: FileSystem = {
  isFile: (p) => {
    try {
      return fs.statSync(p).isFile();
    } catch {
      return false;
    }
  },
  read: (p) => fs.readFileSync(p, "utf8"),
};

/** Every file a relative specifier could mean, so a type-only import is never missed. */
export function resolveRelative(fromFile: string, spec: string, fsys: FileSystem): string[] {
  if (!spec.startsWith("./") && !spec.startsWith("../") && spec !== "." && spec !== "..") return [];
  const base = path.resolve(path.dirname(fromFile), spec);
  // TypeScript lets "./x.js" name "./x.ts".
  const stem = base.replace(/\.(?:[cm]?js|jsx)$/, "");
  const candidates = [base, ...EXTENSIONS.map((e) => base + e), ...EXTENSIONS.map((e) => stem + e)];
  candidates.push(...EXTENSIONS.map((e) => path.join(base, `index${e}`)));
  return [...new Set(candidates)].filter((c) => fsys.isFile(c));
}

/**
 * The static import closure of `files`, limited to files under `root` and outside
 * node_modules. Returns absolute paths, including the inputs.
 */
export function staticClosure(
  files: Iterable<string>,
  root: string,
  fsys: FileSystem = nodeFs,
): Set<string> {
  const seen = new Set<string>();
  const queue = [...files].map((f) => path.resolve(f));
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!SOURCE_FILE.test(file) || file.endsWith(".json")) continue;
    let source: string;
    try {
      source = fsys.read(file);
    } catch {
      continue;
    }
    for (const spec of importSpecifiers(source)) {
      for (const target of resolveRelative(file, spec, fsys)) {
        const rel = path.relative(root, target);
        if (
          rel.startsWith("..") ||
          path.isAbsolute(rel) ||
          rel.split(path.sep).includes("node_modules")
        )
          continue;
        if (!seen.has(target)) queue.push(target);
      }
    }
  }
  return seen;
}

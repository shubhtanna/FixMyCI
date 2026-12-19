import * as fs from "node:fs";
import * as path from "node:path";
import fg from "fast-glob";
import picomatch from "picomatch";
import type { RepoView } from "./contract.js";
import { isIgnoredPath, MODULE_EXT, sha256 } from "./hash.js";
import { jestConfigReferencedFiles } from "./jestconfig.js";

/** PLAN 6.4 global inputs. A change to any of them forces a full run. */
export const GLOBAL_PATTERNS = [
  "**/package.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "**/jest.config.*",
  "**/tsconfig*.json",
  "**/babel.config.*",
  "**/.babelrc*",
  ".nvmrc",
  ".node-version",
  "patches/**",
  ".github/workflows/**",
  "**/.env*",
];
const IGNORE = ["**/node_modules/**", "**/.git/**", "**/.ci-once/**"];

export interface RepoViewOptions {
  /** A parsed Jest config or `jest --showConfig` output; referenced files become global. */
  jestConfig?: unknown;
}

/** Names hashed for a directory listing; a trailing "/" marks subdirectories. */
export function hashListing(names: string[]): string {
  return sha256([...names].sort().join("\n"));
}

/** The A1 directory map: only module files and subdirectories matter for resolution. */
function moduleEntries(names: string[]): string[] {
  return names.filter((n) => n.endsWith("/") || MODULE_EXT.test(n));
}

export function createRepoView(root: string, opts: RepoViewOptions = {}): RepoView {
  const abs = path.resolve(root);
  const fileCache = new Map<string, string | null>();
  const dirCache = new Map<string, string | null>();
  const toAbs = (rel: string) => path.join(abs, rel);
  const listing = (rel: string): string[] | null => {
    try {
      return fs
        .readdirSync(toAbs(rel), { withFileTypes: true })
        .map((d) => (d.isDirectory() ? `${d.name}/` : d.name));
    } catch {
      return null;
    }
  };
  const view: RepoView = {
    root: abs,
    hashFile(rel) {
      if (!fileCache.has(rel)) {
        let h: string | null = null;
        try {
          h = sha256(fs.readFileSync(toAbs(rel)));
        } catch {
          h = null;
        }
        fileCache.set(rel, h);
      }
      return fileCache.get(rel) ?? null;
    },
    hashDir(rel) {
      if (!dirCache.has(rel)) {
        const names = listing(rel);
        dirCache.set(rel, names === null ? null : hashListing(names));
      }
      return dirCache.get(rel) ?? null;
    },
    globalInputFiles(extra) {
      const fromConfig = jestConfigReferencedFiles(
        opts.jestConfig,
        abs,
        (r) => view.hashFile(r) !== null,
      );
      const patterns = [...GLOBAL_PATTERNS, ...extra, ...fromConfig];
      return fg.sync(patterns, { cwd: abs, dot: true, ignore: IGNORE, onlyFiles: true }).sort();
    },
    listDir: (rel) => listing(rel),
    readText(rel) {
      try {
        return fs.readFileSync(toAbs(rel), "utf8");
      } catch {
        return null;
      }
    },
    scanDirs() {
      const out: Record<string, string> = {};
      const walk = (rel: string) => {
        const names = listing(rel);
        if (names === null) return;
        const entries = moduleEntries(names).filter((n) => !isIgnoredPath(n.replace(/\/$/, "")));
        if (entries.length > 0) out[rel === "" ? "." : rel] = hashListing(entries);
        for (const n of entries)
          if (n.endsWith("/")) walk(rel === "" ? n.slice(0, -1) : `${rel}/${n.slice(0, -1)}`);
      };
      walk("");
      return out;
    },
  };
  return view;
}

/** An in-memory repository for unit tests. Keys are repo-relative paths, values contents. */
export function createMemoryRepoView(files: Record<string, string>, root = "/mem"): RepoView {
  const paths = Object.keys(files).filter((p) => !isIgnoredPath(p));
  const children = (dir: string): string[] | null => {
    const prefix = dir === "." || dir === "" ? "" : `${dir}/`;
    const names = new Set<string>();
    for (const p of paths) {
      if (!p.startsWith(prefix)) continue;
      const rest = p.slice(prefix.length);
      const slash = rest.indexOf("/");
      names.add(slash === -1 ? rest : `${rest.slice(0, slash)}/`);
    }
    return names.size === 0 && prefix !== "" ? null : [...names];
  };
  return {
    root,
    hashFile: (rel) => (rel in files ? sha256(files[rel] as string) : null),
    hashDir: (rel) => {
      const names = children(rel);
      return names === null ? null : hashListing(names);
    },
    globalInputFiles: (extra) => {
      const m = picomatch([...GLOBAL_PATTERNS, ...extra], { dot: true });
      return paths.filter((p) => m(p)).sort();
    },
    readText: (rel) => files[rel] ?? null,
    listDir: (rel) => children(rel),
    scanDirs: () => {
      const out: Record<string, string> = {};
      const dirs = new Set<string>(["."]);
      for (const p of paths) {
        const parts = p.split("/");
        for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/"));
      }
      for (const d of dirs) {
        const entries = moduleEntries(children(d) ?? []);
        if (entries.length > 0) out[d] = hashListing(entries);
      }
      return out;
    },
  };
}

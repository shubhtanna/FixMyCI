// Writes the generated Jest configs under .ci-once/. Each spreads the user's own config, so
// every option they set (transform, roots, maxWorkers, setupFiles...) still applies.
//
// Restricting a run to exact files (PLAN §6.7 spike, Jest 30.5.2 source,
// node_modules/jest-config/build/index.js normalize()): `testMatch` and `testRegex` throw if
// both are set, and a non-empty `testRegex` with no `testMatch` makes Jest set testMatch to [].
// @jest/core's SearchSource matches testRegex against the absolute path. So the selected
// config deletes `testMatch` and sets `testRegex` to one anchored, escaped absolute path per
// selected file. No file path is ever passed on the command line.
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

export class UnsupportedConfigError extends Error {}

export interface UserJestConfig {
  /** Absolute path of the file to require; for package.json, `.jest` is used. */
  file: string;
  fromPackageJson: boolean;
  /** For detection and global inputs. From Jest's own loader it is JSON (functions dropped). */
  config: Record<string, unknown>;
  /**
   * Set when the file needs Jest's own loader (TypeScript or ESM configs): the absolute path
   * of the user's `jest-config` module, whose readInitialOptions loads every format Jest does.
   */
  jestConfigModule?: string;
}

// Jest's own search order (jest-config constants, JEST_CONFIG_EXT_ORDER).
const CANDIDATES = [
  "jest.config.js",
  "jest.config.ts",
  "jest.config.mjs",
  "jest.config.cjs",
  "jest.config.mts",
  "jest.config.cts",
  "jest.config.json",
];
const NEEDS_JEST_LOADER = /\.(ts|mts|cts|mjs)$/;

/**
 * Finds and loads the user's Jest config: `configArg` (from `--config`) or the first file
 * Jest itself would pick. Throws (so the caller falls back) if it cannot.
 */
export async function loadUserJestConfig(
  root: string,
  configArg: string | null = null,
  processEnv: Record<string, string | undefined> = process.env,
): Promise<UserJestConfig> {
  const req = createRequire(path.join(root, "package.json"));
  const files = configArg
    ? [path.resolve(root, configArg)]
    : CANDIDATES.map((n) => path.join(root, n)).filter((f) => fs.existsSync(f));
  if (configArg && !fs.existsSync(files[0] as string))
    throw new Error(`Jest config ${configArg} does not exist`);
  const file = files[0];
  if (file && path.basename(file) !== "package.json") {
    const name = path.relative(root, file);
    if (!NEEDS_JEST_LOADER.test(file)) {
      try {
        let loaded: unknown = req(file);
        if (isObject(loaded) && "default" in loaded && loaded.__esModule !== false) {
          loaded = (loaded as { default: unknown }).default ?? loaded;
        }
        const config = typeof loaded === "function" ? await (loaded as () => unknown)() : loaded;
        if (!isObject(config)) throw new Error(`${name} did not export a config object`);
        return { file, fromPackageJson: false, config: checkSupported(config, name) };
      } catch (err) {
        // An ESM .js config ("type": "module") cannot be required on older Node: let Jest load it.
        if (!/ERR_REQUIRE_ESM|ERR_REQUIRE_ASYNC_MODULE|import statement outside/.test(String(err)))
          throw err;
      }
    }
    const jestConfigModule = resolveJestConfigModule(root);
    const config = readWithJest(root, file, jestConfigModule, processEnv);
    return { file, fromPackageJson: false, config: checkSupported(config, name), jestConfigModule };
  }
  const pkgFile = file ?? path.join(root, "package.json");
  const pkg: unknown = fs.existsSync(pkgFile) ? JSON.parse(fs.readFileSync(pkgFile, "utf8")) : {};
  const jest = isObject(pkg) && isObject(pkg.jest) ? pkg.jest : {};
  return { file: pkgFile, fromPackageJson: true, config: checkSupported(jest, "package.json") };
}

/** The user's jest-config, found the way their Jest finds it (hoisted or nested, pnpm too). */
export function resolveJestConfigModule(root: string): string {
  let req = createRequire(path.join(root, "package.json"));
  for (const via of ["jest", "jest-cli", "@jest/core"]) {
    try {
      return req.resolve("jest-config");
    } catch {
      try {
        req = createRequire(req.resolve(`${via}/package.json`));
      } catch {
        // not installed this way; try the next link
      }
    }
  }
  try {
    return req.resolve("jest-config");
  } catch {
    throw new UnsupportedConfigError("cannot find jest-config to load the Jest config file");
  }
}

// Runs in a child `node` (the user's, from PATH), so loaders like ts-node load exactly as in
// their own Jest runs. Functions and RegExps cannot cross as JSON; they are only needed by
// Jest itself, which loads the real file through the generated config.
const READ_SCRIPT = `
const [mod, file] = process.argv.slice(1);
require(mod).readInitialOptions(file, { skipMultipleConfigError: true }).then(
  (r) => process.stdout.write("\\n@@CI_ONCE@@" + JSON.stringify(r.config, (k, v) =>
    typeof v === "function" ? "[function]" : v instanceof RegExp ? String(v) : v)),
  (e) => { console.error(String(e && e.stack || e)); process.exit(1); });
`;

function readWithJest(
  root: string,
  file: string,
  jestConfigModule: string,
  processEnv: Record<string, string | undefined>,
): Record<string, unknown> {
  const res = spawnSync("node", ["-e", READ_SCRIPT, jestConfigModule, file], {
    cwd: root,
    env: processEnv as NodeJS.ProcessEnv,
    encoding: "utf8",
    timeout: 120_000,
  });
  const at = res.stdout?.lastIndexOf("@@CI_ONCE@@") ?? -1;
  if (res.status !== 0 || at < 0)
    throw new Error(
      `Jest could not load ${path.relative(root, file)}: ${(res.stderr ?? "").slice(-300)}`,
    );
  const parsed: unknown = JSON.parse(res.stdout.slice(at + "@@CI_ONCE@@".length));
  if (!isObject(parsed)) throw new Error(`${file} did not produce a config object`);
  return parsed;
}

// Options whose behaviour a generated config cannot preserve faithfully (add-on A6).
function checkSupported(config: Record<string, unknown>, where: string): Record<string, unknown> {
  if (config.projects !== undefined)
    throw new UnsupportedConfigError(`Jest "projects" in ${where}`);
  if (config.coverageThreshold !== undefined) {
    throw new UnsupportedConfigError(`coverageThreshold in ${where} needs the whole suite`);
  }
  if (Array.isArray(config.reporters) && config.reporters.some((r) => r !== "default")) {
    throw new UnsupportedConfigError(`custom Jest reporters in ${where}`);
  }
  return config;
}

/** Resolves the module the recorder environment must extend (CI_ONCE_BASE_ENV). */
export function resolveBaseEnvironment(root: string, user: UserJestConfig): string {
  const req = createRequire(path.join(root, "package.json"));
  const rootDir = path.resolve(path.dirname(user.file), String(user.config.rootDir ?? "."));
  const raw = String(user.config.testEnvironment ?? "node").replace("<rootDir>", rootDir);
  if (raw.startsWith(".") || path.isAbsolute(raw)) return req.resolve(path.resolve(rootDir, raw));
  for (const spec of [`jest-environment-${raw}`, raw]) {
    try {
      return req.resolve(spec);
    } catch {
      // try the next spelling, as Jest does
    }
  }
  throw new Error(`cannot resolve testEnvironment "${raw}"`);
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

export interface ConfigTarget {
  root: string;
  workDir: string; // absolute .ci-once directory
  user: UserJestConfig;
  /** Absolute paths to restrict the run to; null runs every test file. */
  files: string[] | null;
  /** Recorder environment module (absolute), or null for a plain run. */
  recorderEnv: string | null;
  name: string; // file name, e.g. "jest.selected.config.cjs"
}

/** Writes one generated config and returns its absolute path. */
export function writeJestConfig(t: ConfigTarget): string {
  fs.mkdirSync(t.workDir, { recursive: true });
  const viaJest = t.user.jestConfigModule;
  const load = viaJest
    ? "null"
    : t.user.fromPackageJson
      ? `require(${JSON.stringify(t.user.file)}).jest || {}`
      : `require(${JSON.stringify(t.user.file)})`;
  const lines = [
    "// Generated by CI ONCE. Do not edit; it is rewritten on every run.",
    'const path = require("path");',
    `let base = ${load};`,
    "if (base && base.__esModule && base.default) base = base.default;",
    "module.exports = async () => {",
    viaJest
      ? // TypeScript and ESM configs: Jest's own loader, exactly as Jest loads the file itself.
        `  const b = (await require(${JSON.stringify(viaJest)}).readInitialOptions(${JSON.stringify(t.user.file)}, { skipMultipleConfigError: true })).config;`
      : '  const b = typeof base === "function" ? await base() : base;',
    `  const c = { ...b, rootDir: path.resolve(${JSON.stringify(path.dirname(t.user.file))}, b.rootDir || ".") };`,
    `  c.cacheDirectory = ${JSON.stringify(path.join(t.workDir, "jest-cache"))};`,
  ];
  if (t.files) {
    // Jest matches real paths; a workspace reached through a symlink (macOS /var -> /private/var)
    // would otherwise match nothing. Both spellings are listed, so neither can be missed.
    const regexes = [...new Set(t.files.flatMap((f) => [path.resolve(f), realPath(f)]))].map(
      (f) => `^${escapeRegex(f)}$`,
    );
    lines.push("  delete c.testMatch;", `  c.testRegex = ${JSON.stringify(regexes)};`);
  }
  if (t.recorderEnv) lines.push(`  c.testEnvironment = ${JSON.stringify(t.recorderEnv)};`);
  lines.push("  return c;", "};", "");
  const out = path.join(t.workDir, t.name);
  fs.writeFileSync(out, lines.join("\n"));
  return out;
}

function realPath(f: string): string {
  try {
    return fs.realpathSync(f);
  } catch {
    return path.resolve(f);
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

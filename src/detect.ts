// Zero-config detection (add-on B9): package manager, test command, test runner, jest binary.
// Pure: every file read goes through `read`, so tests can use an in-memory tree.

export type PackageManager = "npm" | "yarn" | "pnpm";
export type TestRunner = "jest" | "vitest" | "unknown";

export interface Detected {
  packageManager: PackageManager;
  testCommand: string;
  jestBin: string;
  runner: TestRunner;
  /** Non-null when CI ONCE cannot handle this project and must run the test command as is. */
  unsupported: string | null;
}

export type ReadFile = (rel: string) => string | null;

export function detectPackageManager(read: ReadFile): PackageManager {
  if (read("pnpm-lock.yaml") !== null) return "pnpm";
  if (read("yarn.lock") !== null) return "yarn";
  return "npm";
}

interface PackageJson {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  workspaces?: unknown;
  jest?: unknown;
}

function parsePackageJson(read: ReadFile): PackageJson | null {
  const text = read("package.json");
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === "object" ? (parsed as PackageJson) : null;
  } catch {
    return null;
  }
}

export function detectRunner(pkg: PackageJson | null, testScript: string): TestRunner {
  if (/\bvitest\b/.test(testScript)) return "vitest";
  if (/\bjest\b/.test(testScript)) return "jest";
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies };
  const hasJest = "jest" in deps || pkg?.jest !== undefined;
  if (hasJest) return "jest";
  if ("vitest" in deps) return "vitest";
  return "unknown";
}

export function detect(read: ReadFile, inputs: { testCommand: string; jestBin: string }): Detected {
  const packageManager = detectPackageManager(read);
  const pkg = parsePackageJson(read);
  const testScript = pkg?.scripts?.test ?? "";
  const defaultCommand = packageManager === "npm" ? "npm test" : `${packageManager} test`;
  const testCommand = inputs.testCommand.trim() || (testScript ? defaultCommand : "npm test");
  const jestBin =
    inputs.jestBin.trim() || (packageManager === "npm" ? "npx jest" : `${packageManager} jest`);
  const runner = detectRunner(pkg, `${inputs.testCommand} ${testScript}`);
  let unsupported: string | null = null;
  if (pkg === null) unsupported = "No readable package.json: running your test command";
  else if (runner === "vitest") unsupported = "Vitest not supported yet: running your test command";
  else if (runner === "unknown")
    unsupported = "Could not find Jest in package.json: running your test command";
  return { packageManager, testCommand, jestBin, runner, unsupported };
}

// Setups CI ONCE cannot yet select for safely (A6). Each returns a clear reason so the
// Action falls back to the user's full test command and says why, never silently.

export interface DetectArgs {
  packageJson: unknown;
  jestConfig: unknown;
  testCommand: string;
  /** True when the caller knows this job runs in a matrix. */
  matrixProvided?: boolean;
  matrixValues?: Record<string, unknown> | null;
  /** pnpm-workspace.yaml exists at the repo root. */
  pnpmWorkspace?: boolean;
}

const PLAIN_COMMANDS = new Set([
  "jest",
  "npx jest",
  "npm test",
  "npm run test",
  "npm t",
  "yarn test",
  "yarn jest",
  "pnpm test",
  "pnpm run test",
  "pnpm jest",
]);
// Flags whose effect is preserved because CI ONCE passes them itself or they don't change
// which tests run or how results are judged.
const PRESERVED_FLAGS = new Set(["--ci"]);

function obj(x: unknown): Record<string, unknown> | null {
  return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
}

function jestConfigs(cfg: unknown): Record<string, unknown>[] {
  const c = obj(cfg);
  if (!c) return [];
  if (Array.isArray(c.configs))
    return c.configs
      .map(obj)
      .filter((x): x is Record<string, unknown> => x !== null)
      .concat(obj(c.globalConfig) ?? []);
  return [c];
}

export function detectUnsupported(a: DetectArgs): string | null {
  const pkg = obj(a.packageJson);
  if (pkg && pkg.workspaces !== undefined)
    return "npm/yarn workspaces (monorepo linked packages) are not supported yet";
  if (a.pnpmWorkspace) return "pnpm workspaces (monorepo linked packages) are not supported yet";
  const configs = jestConfigs(a.jestConfig);
  const pkgJest = obj(pkg?.jest);
  if (pkgJest) configs.push(pkgJest);
  for (const c of configs) {
    if (c.coverageThreshold !== undefined && c.coverageThreshold !== null)
      return "coverageThreshold is set: a partial run cannot check coverage thresholds";
    if (Array.isArray(c.projects) && c.projects.length > 0)
      return "Jest `projects` are not supported yet";
    if (Array.isArray(c.reporters)) {
      const custom = c.reporters.filter((r) => (Array.isArray(r) ? r[0] : r) !== "default");
      if (custom.length > 0) return "custom Jest reporters cannot be preserved";
    }
  }
  const cmd = a.testCommand.trim().replace(/\s+/g, " ");
  let base = cmd;
  const parts = cmd.split(" ");
  while (parts.length > 0 && PRESERVED_FLAGS.has(parts[parts.length - 1] as string)) parts.pop();
  base = parts.join(" ").replace(/ --$/, "");
  if (!PLAIN_COMMANDS.has(base))
    return `test command has flags or arguments CI ONCE cannot preserve: "${a.testCommand}"`;
  if (pkg && /^(npm|yarn|pnpm)/.test(base)) {
    const script = obj(pkg.scripts)?.test;
    if (typeof script !== "string") return "package.json has no test script";
    const s = script.trim().replace(/\s+/g, " ");
    const sp = s
      .split(" ")
      .filter((p) => !PRESERVED_FLAGS.has(p))
      .join(" ");
    if (sp !== "jest") return `package.json test script is not plain jest: "${script}"`;
  }
  if (a.matrixProvided && (!a.matrixValues || Object.keys(a.matrixValues).length === 0))
    return "matrix job without matrix values: pass the matrix so baselines don't mix environments";
  return null;
}

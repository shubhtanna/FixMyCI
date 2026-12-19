// Setups CI ONCE cannot yet select for safely (A6). Each returns a clear reason so the
// Action falls back to the user's full test command and says why, never silently. The test
// command itself is checked by parseTestCommand (jest-command.ts).

export interface DetectArgs {
  packageJson: unknown;
  jestConfig: unknown;
  /** True when the caller knows this job runs in a matrix. */
  matrixProvided?: boolean;
  matrixValues?: Record<string, unknown> | null;
  /** pnpm-workspace.yaml exists at the repo root. */
  pnpmWorkspace?: boolean;
  /**
   * The test command collects coverage (`--coverage`). Jest checks coverageThreshold only when
   * coverage is collected, so an inert threshold is fine. Unknown (undefined) counts as on.
   */
  coverage?: boolean;
}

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
  const coverageOn = a.coverage !== false || configs.some((c) => c.collectCoverage === true);
  for (const c of configs) {
    if (coverageOn && c.coverageThreshold !== undefined && c.coverageThreshold !== null)
      return "coverageThreshold is checked on coverage runs: a partial run cannot check it (collect coverage on full runs only, see LIMITATIONS)";
    if (Array.isArray(c.projects) && c.projects.length > 0)
      return "Jest `projects` are not supported yet";
    if (Array.isArray(c.reporters)) {
      const custom = c.reporters.filter((r) => (Array.isArray(r) ? r[0] : r) !== "default");
      if (custom.length > 0) return "custom Jest reporters cannot be preserved";
    }
  }
  if (a.matrixProvided && (!a.matrixValues || Object.keys(a.matrixValues).length === 0))
    return "matrix job without matrix values: pass the matrix so baselines don't mix environments";
  return null;
}

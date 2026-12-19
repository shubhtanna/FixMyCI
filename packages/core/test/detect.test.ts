import { describe, expect, it } from "vitest";
import { detectUnsupported } from "../src/index.js";

const pkg = { scripts: { test: "jest" } };
const ok = { packageJson: pkg, jestConfig: { testEnvironment: "node" } };

describe("detectUnsupported (A6)", () => {
  it("plain setups are supported", () => {
    expect(detectUnsupported(ok)).toBeNull();
  });
  it("workspaces", () => {
    expect(
      detectUnsupported({ ...ok, packageJson: { ...pkg, workspaces: ["packages/*"] } }),
    ).toMatch(/workspaces/);
    expect(detectUnsupported({ ...ok, pnpmWorkspace: true })).toMatch(/pnpm workspaces/);
  });
  it("coverageThreshold (config, showConfig output, package.json jest key)", () => {
    expect(
      detectUnsupported({ ...ok, jestConfig: { coverageThreshold: { global: { lines: 80 } } } }),
    ).toMatch(/coverageThreshold/);
    expect(
      detectUnsupported({
        ...ok,
        jestConfig: { configs: [{}], globalConfig: { coverageThreshold: {} } },
      }),
    ).toMatch(/coverageThreshold/);
    expect(
      detectUnsupported({ ...ok, packageJson: { ...pkg, jest: { coverageThreshold: {} } } }),
    ).toMatch(/coverageThreshold/);
  });
  it("coverageThreshold is fine when coverage is never collected (Jest ignores it then)", () => {
    const cfg = { coverageThreshold: { global: { lines: 80 } } };
    expect(detectUnsupported({ ...ok, jestConfig: cfg, coverage: false })).toBeNull();
    expect(detectUnsupported({ ...ok, jestConfig: cfg, coverage: true })).toMatch(
      /coverageThreshold/,
    );
    expect(
      detectUnsupported({ ...ok, jestConfig: { ...cfg, collectCoverage: true }, coverage: false }),
    ).toMatch(/coverageThreshold/);
    expect(
      detectUnsupported({
        ...ok,
        jestConfig: { configs: [{}], globalConfig: { ...cfg, collectCoverage: true } },
        coverage: false,
      }),
    ).toMatch(/coverageThreshold/);
  });
  it("projects", () => {
    expect(detectUnsupported({ ...ok, jestConfig: { projects: ["a", "b"] } })).toMatch(/projects/);
  });
  it("custom reporters; default alone is fine", () => {
    expect(detectUnsupported({ ...ok, jestConfig: { reporters: ["default"] } })).toBeNull();
    expect(
      detectUnsupported({ ...ok, jestConfig: { reporters: ["default", ["jest-junit", {}]] } }),
    ).toMatch(/reporters/);
  });
  it("matrix job without values", () => {
    expect(detectUnsupported({ ...ok, matrixProvided: true, matrixValues: null })).toMatch(
      /matrix/,
    );
    expect(
      detectUnsupported({ ...ok, matrixProvided: true, matrixValues: { node: 20 } }),
    ).toBeNull();
  });
});

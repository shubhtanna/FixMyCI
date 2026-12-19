import { describe, expect, it } from "vitest";
import { detectUnsupported } from "../src/index.js";

const pkg = { scripts: { test: "jest" } };
const ok = { packageJson: pkg, jestConfig: { testEnvironment: "node" }, testCommand: "npm test" };

describe("detectUnsupported (A6)", () => {
  it("plain setups are supported", () => {
    expect(detectUnsupported(ok)).toBeNull();
    for (const c of ["jest", "npx jest", "npm run test", "yarn test", "pnpm test", "jest --ci"])
      expect(detectUnsupported({ ...ok, testCommand: c })).toBeNull();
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
  it("projects", () => {
    expect(detectUnsupported({ ...ok, jestConfig: { projects: ["a", "b"] } })).toMatch(/projects/);
  });
  it("custom reporters; default alone is fine", () => {
    expect(detectUnsupported({ ...ok, jestConfig: { reporters: ["default"] } })).toBeNull();
    expect(
      detectUnsupported({ ...ok, jestConfig: { reporters: ["default", ["jest-junit", {}]] } }),
    ).toMatch(/reporters/);
  });
  it("unknown flags or custom test scripts", () => {
    expect(detectUnsupported({ ...ok, testCommand: "npx jest --shard=1/2" })).toMatch(
      /cannot preserve/,
    );
    expect(detectUnsupported({ ...ok, testCommand: "npm test -- --coverage" })).toMatch(
      /cannot preserve/,
    );
    expect(detectUnsupported({ ...ok, testCommand: "make test" })).toMatch(/cannot preserve/);
    expect(
      detectUnsupported({ ...ok, packageJson: { scripts: { test: "jest --runInBand" } } }),
    ).toMatch(/not plain jest/);
    expect(detectUnsupported({ ...ok, packageJson: { scripts: {} } })).toMatch(/no test script/);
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

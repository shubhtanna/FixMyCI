import { describe, expect, it } from "vitest";
import { type JestCommand, parseTestCommand, tokenize } from "../src/index.js";

const ok = (cmd: string, scripts: Record<string, string> | null = null): JestCommand => {
  const r = parseTestCommand(cmd, scripts);
  if (!r.ok) throw new Error(`expected ok for "${cmd}": ${r.reason}`);
  return r.command;
};
const refused = (cmd: string, scripts: Record<string, string> | null = null): string => {
  const r = parseTestCommand(cmd, scripts);
  if (r.ok) throw new Error(`expected refusal for "${cmd}"`);
  return r.reason;
};

describe("tokenize", () => {
  it("splits words and quotes", () => {
    expect(tokenize(`jest --collectCoverageFrom='src/**/*.ts' -c "a b.js"`)).toEqual([
      "jest",
      "--collectCoverageFrom=src/**/*.ts",
      "-c",
      "a b.js",
    ]);
  });
  it("refuses shell syntax", () => {
    for (const c of [
      "a && jest",
      "jest; echo",
      "jest | tee x",
      "jest > out",
      "A=$B jest",
      "jest *.ts",
    ])
      expect(tokenize(c), c).toBeNull();
  });
});

describe("parseTestCommand", () => {
  it("plain commands, direct and through package.json", () => {
    const scripts = { test: "jest" };
    for (const c of [
      "jest",
      "npx jest",
      "npm test",
      "npm run test",
      "npm t",
      "yarn test",
      "pnpm test",
      "jest --ci",
      "yarn jest",
      "pnpm exec jest",
      "node_modules/.bin/jest",
    ]) {
      const cmd = ok(c, scripts);
      expect(cmd.args, c).toEqual([]);
      expect(cmd.config, c).toBeNull();
    }
  });

  it("real-world scripts (class-validator, react-hook-form, ts-jest)", () => {
    const cv = ok("npm test", { test: "jest --coverage --verbose" });
    expect(cv.args).toEqual(["--coverage", "--verbose"]);
    expect(cv.coverage).toBe(true);
    expect(ok("jest --config ./scripts/jest/jest.config.js").config).toBe(
      "./scripts/jest/jest.config.js",
    );
    expect(ok("jest -c=jest.config.ts").config).toBe("jest.config.ts");
    const ci = ok("jest --runInBand --no-cache --coverage --verbose");
    expect(ci.args).toEqual(["--runInBand", "--no-cache", "--coverage", "--verbose"]);
  });

  it("value flags in both spellings", () => {
    expect(ok("jest -w 2 --maxWorkers=50% --testTimeout 10000").args).toEqual([
      "-w",
      "2",
      "--maxWorkers=50%",
      "--testTimeout",
      "10000",
    ]);
    expect(ok("jest --bail").args).toEqual(["--bail"]);
    expect(ok("jest --bail 3").args).toEqual(["--bail", "3"]);
    expect(refused("jest --testTimeout")).toMatch(/needs a value/);
  });

  it("follows script indirection and extra args", () => {
    const scripts = { test: "npm run test:unit", "test:unit": "jest --silent" };
    expect(ok("npm test", scripts).args).toEqual(["--silent"]);
    expect(ok("npm test -- --coverage", { test: "jest" }).args).toEqual(["--coverage"]);
    expect(ok("yarn test --coverage", { test: "jest" }).args).toEqual(["--coverage"]);
    expect(refused("npm test --coverage", { test: "jest" })).toMatch(/npm options/);
    expect(refused("npm run a", { a: "npm run a" })).toMatch(/too deeply/);
  });

  it("env prefixes and node flags", () => {
    const tz = ok("cross-env TZ=UTC NODE_ENV=test jest");
    expect(tz.env).toEqual({ TZ: "UTC", NODE_ENV: "test" });
    const esm = ok("node --experimental-vm-modules node_modules/jest/bin/jest.js");
    expect(esm.nodeOptions).toEqual(["--experimental-vm-modules"]);
    expect(refused("node --inspect node_modules/jest/bin/jest.js")).toMatch(/node flag/);
  });

  it("refuses what would change which tests run or how they are judged", () => {
    for (const c of [
      "jest --shard=1/2",
      "jest -t login",
      "jest --testNamePattern=x",
      "jest src/feature1",
      "jest -u",
      "jest --updateSnapshot",
      "jest --onlyChanged",
      "jest --env=jsdom",
      "jest --reporters=jest-junit",
      "jest --json",
      "jest --coverageThreshold={}",
      "jest --verbose=yes",
    ])
      expect(refused(c), c).toMatch(/cannot select safely|unexpected value|not a single/);
    expect(refused("jest --config '{\"a\":1}'")).toMatch(/JSON --config/);
  });

  it("refuses commands that are more than Jest, with a fix", () => {
    expect(refused("make test")).toMatch(/does not run Jest/);
    expect(refused("npm test", { test: "yarn lint && jest" })).toMatch(/test-command/);
    expect(refused("npm test", { test: "vitest" })).toMatch(/does not run Jest/);
    expect(refused("npm test", {})).toMatch(/no "test" script/);
    expect(refused("npm test", { test: "jest", pretest: "npm run build" })).toMatch(/pretest/);
    expect(refused("npm test", { test: "jest", posttest: "x" })).toMatch(/posttest/);
  });

  it("the signature separates different flag sets", () => {
    expect(ok("jest --coverage").signature).not.toBe(ok("jest").signature);
    expect(ok("npm test", { test: "jest" }).signature).toBe(ok("npx jest").signature);
    expect(ok("A=1 B=2 jest").signature).toBe(ok("B=2 A=1 jest").signature);
  });
});

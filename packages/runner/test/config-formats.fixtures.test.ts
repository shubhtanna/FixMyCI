// Real Jest (fixtures/node_modules, Jest 30) driven through CI ONCE's driver, for every config
// shape real projects use: TypeScript and ESM configs (loaded by Jest's own readInitialOptions),
// an ESM .js config, and a custom config path in a subfolder with its own rootDir.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { parseTestCommand } from "../../core/src/index.js";
import { jestConfigReferencedFiles } from "../../core/src/jestconfig.js";
import { createJestDriver } from "../src/driver.js";
import { spawnExec } from "../src/exec.js";
import { loadUserJestConfig } from "../src/jest-config.js";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const modules = path.join(repoRoot, "fixtures", "node_modules");
const recorderDir = path.join(repoRoot, "packages", "jest-recorder", "build");

function project(files: Record<string, string>, pkg: object = {}): string {
  // Real path: on macOS the temp folder is a symlink, and the driver works with real paths.
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ci-once-cfg-")));
  fs.symlinkSync(modules, path.join(root, "node_modules"), "dir");
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "p", ...pkg }));
  const all: Record<string, string> = {
    "src/add.js": "exports.add = (a, b) => a + b;\n",
    "src/mul.js": "exports.mul = (a, b) => a * b;\n",
    "test/add.test.js": `const { add } = require("../src/add");\ntest("add", () => expect(add(1, 2)).toBe(3));\n`,
    "test/mul.test.js": `const { mul } = require("../src/mul");\ntest("mul", () => expect(mul(2, 3)).toBe(6));\n`,
    ...files,
  };
  for (const [rel, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}

async function drive(root: string, script: string) {
  const parsed = parseTestCommand("npm test", { test: script });
  if (!parsed.ok) throw new Error(parsed.reason);
  const jest = await createJestDriver({
    root,
    workDir: path.join(root, ".ci-once"),
    jestBin: path.join(modules, ".bin", "jest"),
    processEnv: { ...process.env },
    exec: spawnExec,
    clock: () => performance.now(),
    recorderDir,
    command: parsed.command,
  });
  return { jest, command: parsed.command };
}

async function expectSelectsAndRecords(root: string, script: string) {
  const { jest } = await drive(root, script);
  expect(await jest.listTests()).toEqual(["test/add.test.js", "test/mul.test.js"]);
  const one = await jest.run(["test/mul.test.js"], { record: false, retry: false });
  expect(one.results.map((r) => [r.file, r.status])).toEqual([["test/mul.test.js", "passed"]]);
  const full = await jest.run(null, { record: true, retry: false });
  expect(full.exitCode).toBe(0);
  // The recorder wrapped the user's environment: each file's own inputs, and only those.
  const add = full.records.find((r) => r.testPath.endsWith("add.test.js"));
  expect(add?.reads.some((p) => p.endsWith("src/add.js"))).toBe(true);
  expect(add?.reads.some((p) => p.endsWith("src/mul.js"))).toBe(false);
  return jest;
}

describe("Jest config formats, real Jest", () => {
  it("jest.config.ts (TypeScript, loaded by Jest itself)", async () => {
    const root = project({
      "jest.config.ts": `import type {} from "node:fs";\nconst roots: string[] = ["<rootDir>/test"];\nexport default { testEnvironment: "node", roots };\n`,
    });
    const user = await loadUserJestConfig(root);
    expect(user.jestConfigModule).toBeTruthy();
    expect(user.config.roots).toEqual(["<rootDir>/test"]);
    await expectSelectsAndRecords(root, "jest");
  });

  it("jest.config.mjs and an ESM jest.config.js", async () => {
    await expectSelectsAndRecords(
      project({ "jest.config.mjs": `export default { testEnvironment: "node" };\n` }),
      "jest",
    );
    await expectSelectsAndRecords(
      project(
        { "jest.config.js": `export default { testEnvironment: "node" };\n` },
        { type: "module" },
      ),
      "jest --verbose",
    );
  });

  it("a custom --config path in a subfolder, rootDir and setup files resolved from it", async () => {
    const root = project({
      "configs/unit.cjs": `module.exports = { rootDir: "..", testEnvironment: "node", setupFiles: ["<rootDir>/configs/setup.js"] };\n`,
      "configs/setup.js": "globalThis.setupRan = true;\n",
      "test/setup.test.js": `test("setup", () => expect(globalThis.setupRan).toBe(true));\n`,
    });
    const { jest } = await drive(root, "jest --config configs/unit.cjs --coverage");
    expect(jest.configFile).toBe(path.join(root, "configs", "unit.cjs"));
    expect(
      jestConfigReferencedFiles(jest.config, root, (r) => fs.existsSync(path.join(root, r))),
    ).toEqual(["configs/setup.js"]);
    const run = await jest.run(["test/setup.test.js"], { record: false, retry: false });
    expect(run.results.map((r) => r.status)).toEqual(["passed"]);
    // --coverage was passed through: Jest wrote a coverage folder.
    expect(fs.existsSync(path.join(root, "coverage"))).toBe(true);
  });

  it("env assignments from the command reach the tests", async () => {
    const root = project({
      "jest.config.js": `module.exports = { testEnvironment: "node" };\n`,
      "test/tz.test.js": `test("tz", () => expect(process.env.CI_ONCE_TZ_PROBE).toBe("yes"));\n`,
    });
    const { jest } = await drive(root, "cross-env CI_ONCE_TZ_PROBE=yes jest");
    const run = await jest.run(["test/tz.test.js"], { record: false, retry: false });
    expect(run.results.map((r) => r.status)).toEqual(["passed"]);
  });
});

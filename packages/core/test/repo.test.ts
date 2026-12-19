import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  createMemoryRepoView,
  createRepoView,
  isNondeterministicSource,
  jestConfigReferencedFiles,
} from "../src/index.js";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "ci-once-core-"));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
const put = (rel: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
};
put("package.json", "{}");
put("package-lock.json", "{}");
put("tsconfig.build.json", "{}");
put(".env.test", "A=1");
put(".github/workflows/ci.yml", "on: push");
put("patches/x.patch", "");
put("jest/setup.js", "");
put("src/a.ts", "export const a = 1;");
put("src/mocks/fileMock.js", "");
put("node_modules/dep/package.json", "{}");
put("README.md", "hi");

describe("createRepoView", () => {
  it("finds global inputs, ignoring node_modules, plus Jest-config references", () => {
    const repo = createRepoView(root, {
      jestConfig: {
        setupFilesAfterEnv: ["<rootDir>/jest/setup.js"],
        moduleNameMapper: {
          "\\.css$": "<rootDir>/src/mocks/fileMock.js",
          "^@/(.*)$": "<rootDir>/src/$1",
        },
        testEnvironment: "node",
      },
    });
    expect(repo.globalInputFiles([])).toEqual(
      [
        ".env.test",
        ".github/workflows/ci.yml",
        "jest/setup.js",
        "package-lock.json",
        "package.json",
        "patches/x.patch",
        "src/a.ts",
        "src/mocks/fileMock.js",
        "tsconfig.build.json",
      ].sort(),
    );
  });
  it("hashes files and directory listings; missing => null", () => {
    const repo = createRepoView(root);
    expect(repo.hashFile("src/a.ts")).toMatch(/^[0-9a-f]{64}$/);
    expect(repo.hashFile("nope.ts")).toBeNull();
    expect(repo.hashDir("src")).toMatch(/^[0-9a-f]{64}$/);
    expect(repo.hashDir("nope")).toBeNull();
    const before = repo.hashDir("src");
    put("src/b.ts", "");
    expect(createRepoView(root).hashDir("src")).not.toBe(before);
  });
  it("scanDirs covers module files and subdirectories, skipping node_modules", () => {
    const dirs = createRepoView(root).scanDirs?.() ?? {};
    expect(Object.keys(dirs)).toContain("src");
    expect(Object.keys(dirs)).toContain("src/mocks");
    expect(Object.keys(dirs).some((d) => d.includes("node_modules"))).toBe(false);
  });
  it("memory view agrees on structure", () => {
    const m = createMemoryRepoView({ "src/a.ts": "x", "src/b/c.ts": "y", "package.json": "{}" });
    expect(m.listDir?.("src")?.sort()).toEqual(["a.ts", "b/"]);
    expect(m.hashDir("missing")).toBeNull();
    expect(m.globalInputFiles([])).toEqual(["package.json"]);
  });
});

describe("jestConfigReferencedFiles", () => {
  it("reads --showConfig shapes and skips packages", () => {
    const cfg = {
      configs: [
        {
          setupFiles: [path.join(root, "jest/setup.js")],
          transform: [["\\.js$", path.join(root, "node_modules/babel-jest/x.js"), {}]],
          testEnvironment: "/usr/lib/node_modules/jest-environment-node/index.js",
        },
      ],
    };
    expect(jestConfigReferencedFiles(cfg, root, () => true)).toEqual(["jest/setup.js"]);
    expect(jestConfigReferencedFiles(null, root, () => true)).toEqual([]);
  });
});

describe("nondeterminism scan", () => {
  it("flags Date, Math.random, randomUUID, performance.now", () => {
    for (const s of ["new Date()", "Math.random()", "crypto.randomUUID()", "performance.now()"])
      expect(isNondeterministicSource(s)).toBe(true);
    expect(isNondeterministicSource("const x = 1 + 2;")).toBe(false);
  });
});

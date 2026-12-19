import { describe, expect, it } from "vitest";
import { detect } from "./detect.js";

const tree = (files: Record<string, string>) => (rel: string) => files[rel] ?? null;
const none = { testCommand: "", jestBin: "" };

describe("detect", () => {
  it("defaults to npm and npm test with jest", () => {
    const d = detect(tree({ "package.json": JSON.stringify({ scripts: { test: "jest" } }) }), none);
    expect(d).toMatchObject({
      packageManager: "npm",
      testCommand: "npm test",
      jestBin: "npx jest",
      runner: "jest",
      unsupported: null,
    });
  });
  it("detects pnpm and yarn from lockfiles", () => {
    const pkg = JSON.stringify({ scripts: { test: "jest" } });
    expect(detect(tree({ "package.json": pkg, "pnpm-lock.yaml": "" }), none)).toMatchObject({
      packageManager: "pnpm",
      testCommand: "pnpm test",
      jestBin: "pnpm jest",
    });
    expect(detect(tree({ "package.json": pkg, "yarn.lock": "" }), none)).toMatchObject({
      packageManager: "yarn",
      jestBin: "yarn jest",
    });
  });
  it("falls back clearly for vitest", () => {
    const d = detect(
      tree({
        "package.json": JSON.stringify({
          scripts: { test: "vitest run" },
          devDependencies: { vitest: "1" },
        }),
      }),
      none,
    );
    expect(d.unsupported).toBe("Vitest not supported yet: running your test command");
  });
  it("finds jest in devDependencies behind a custom script", () => {
    const d = detect(
      tree({
        "package.json": JSON.stringify({
          scripts: { test: "node scripts/t.js" },
          devDependencies: { jest: "30" },
        }),
      }),
      none,
    );
    expect(d.runner).toBe("jest");
  });
  it("keeps explicit inputs", () => {
    const d = detect(tree({ "package.json": "{}" }), {
      testCommand: "npx jest --ci",
      jestBin: "node_modules/.bin/jest",
    });
    expect(d).toMatchObject({
      testCommand: "npx jest --ci",
      jestBin: "node_modules/.bin/jest",
      runner: "jest",
    });
  });
  it("falls back without package.json", () => {
    expect(detect(tree({}), none).unsupported).toMatch(/package.json/);
  });
});

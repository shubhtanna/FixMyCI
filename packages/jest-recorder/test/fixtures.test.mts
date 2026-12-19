import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { staticClosure } from "../../core/src/imports.js";
import { fixturesRoot, recordFixture } from "./harness.mjs";

// Phase 2 exit check: for fixtures F1–F6, the recorded inputs (plus static import widening)
// must equal the hand-written expected sets exactly, and taint flags must be right.

interface Expected {
  inputs: string[];
  listedDirs?: string[];
  envKeys?: string[];
  taints?: string[];
}

// Project-wide files; Phase 3 treats these as global inputs, not per-file ones.
const GLOBAL = new Set(["jest.config.cjs", "tsconfig.json", "package.json"]);

const FIXTURES = [
  "f1-static-chain",
  "f2-dynamic",
  "f3-fs-reads",
  "f4-snapshot",
  "f5-env",
  "f6-taint",
];

describe.each(FIXTURES)("%s", (name) => {
  const dir = path.join(fixturesRoot, name);
  const expected = JSON.parse(fs.readFileSync(path.join(dir, "expected.json"), "utf8")) as Record<
    string,
    Expected
  >;
  const { records } = recordFixture(dir);
  const byTest = new Map(records.map((r) => [path.relative(dir, r.testPath), r]));

  it("records every test file", () =>
    expect([...byTest.keys()].sort()).toEqual(Object.keys(expected).sort()));

  for (const [testFile, exp] of Object.entries(expected)) {
    it(`${testFile}: inputs, listings, env keys and taints match`, () => {
      const rec = byTest.get(testFile);
      expect(rec).toBeDefined();
      if (!rec) return;
      const widened = [...staticClosure(rec.reads, dir)]
        .map((p) => path.relative(dir, p))
        .filter((p) => !GLOBAL.has(p));
      expect(widened.sort()).toEqual([...exp.inputs].sort());
      expect(rec.listedDirs.map((p) => path.relative(dir, p)).sort()).toEqual(
        [...(exp.listedDirs ?? [])].sort(),
      );
      expect(rec.envKeys).toEqual([...(exp.envKeys ?? [])].sort());
      expect([...new Set(rec.taints.map((t) => t.kind))].sort()).toEqual(
        [...(exp.taints ?? [])].sort(),
      );
    });
  }
});

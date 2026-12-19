import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import type { Baseline } from "../../core/src/contract.js";
import { expandHashes, internHashes, LocalFolderStore } from "../src/store.js";

const h1 = "a".repeat(64);
const h2 = `sha256:${"b".repeat(64)}`;
const sample = {
  commit: "abc",
  testFiles: {
    "a.test.ts": { inputs: { "x.ts": h1, "y.ts": h1 }, envKeys: { HOME: h2, TZ: "UTC" } },
    "b.test.ts": { inputs: { "x.ts": h1 } },
  },
};

describe("hash interning (A5)", () => {
  it("stores each hash once and round-trips exactly", () => {
    const i = internHashes(sample);
    expect(i.hashes).toEqual([h1, h2]);
    expect(JSON.stringify(i.data)).not.toContain(h1);
    expect(expandHashes(JSON.parse(JSON.stringify(i)))).toEqual(sample);
  });
  it("passes a plain baseline through and rejects a bad index", () => {
    expect(expandHashes(sample)).toEqual(sample);
    expect(() => expandHashes({ interned: 1, hashes: [], data: { x: "#3" } })).toThrow(/corrupt/);
  });
});

describe("LocalFolderStore", () => {
  it("saves, loads and invalidates", async () => {
    const store = new LocalFolderStore(fs.mkdtempSync(path.join(os.tmpdir(), "ci-once-store-")));
    expect(await store.load("k")).toBeNull();
    expect(await store.save("k", sample as unknown as Baseline)).toBeNull();
    expect((await store.load("k"))?.baseline).toEqual(sample);
    await store.invalidate("k");
    expect(await store.load("k")).toBeNull();
  });
});

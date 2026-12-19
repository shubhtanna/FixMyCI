import { copyFileSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ActionsCacheStore, type CacheApi, keyPrefix, saveKey } from "./cache-store.js";

const log = { info() {}, warning() {}, debug() {} };

/** Fake Actions cache: immutable keys, prefix restore returns the newest. */
function fakeCache(dir: string): CacheApi & { keys: string[] } {
  const keys: string[] = [];
  return {
    keys,
    async saveCache(paths, key) {
      if (keys.includes(key)) throw new Error("reserved");
      keys.push(key);
      copyFileSync(paths[0] as string, path.join(dir, encodeURIComponent(key)));
      return 1;
    },
    async restoreCache(paths, primary, restoreKeys = []) {
      const hit = keys.includes(primary)
        ? primary
        : [...keys].reverse().find((k) => restoreKeys.some((r) => k.startsWith(r)));
      if (!hit) return undefined;
      copyFileSync(path.join(dir, encodeURIComponent(hit)), paths[0] as string);
      return hit;
    },
  };
}

describe("ActionsCacheStore", () => {
  it("rolls one baseline per envKey by prefix", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "cio-"));
    const c = fakeCache(tmp);
    const pruned: (string | null)[] = [];
    const pruner = {
      prune: async (_p: string, keep: string | null) => {
        pruned.push(keep);
      },
    };
    const s1 = new ActionsCacheStore(c, { id: 1, attempt: 1 }, log, pruner, path.join(tmp, "w"));
    expect(await s1.load("E")).toBeNull();
    await s1.save("E", { n: 1 });
    const s2 = new ActionsCacheStore(c, { id: 2, attempt: 1 }, log, pruner, path.join(tmp, "w"));
    await s2.save("E", { n: 2 });
    const s3 = new ActionsCacheStore(c, { id: 3, attempt: 1 }, log, null, path.join(tmp, "w"));
    expect(await s3.load("E")).toEqual({ baseline: { n: 2 }, key: saveKey("E", 2, 1) });
    expect(await s3.load("F")).toBeNull();
    expect(pruned).toEqual([saveKey("E", 1, 1), saveKey("E", 2, 1)]);
    expect(keyPrefix("E")).toBe("ci-once-v1-E-");
  });
  it("never throws when a save fails", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "cio-"));
    const c = fakeCache(tmp);
    const s = new ActionsCacheStore(c, { id: 1, attempt: 1 }, log, null, path.join(tmp, "w"));
    await s.save("E", {});
    await expect(s.save("E", {})).resolves.toMatch(/could not save/);
  });
});

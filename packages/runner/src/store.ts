// Where baselines live between runs. The Action layer implements BaselineStore on the Actions
// cache (one rolling key per envKey, add-on A5); LocalFolderStore serves local runs and tests.
import * as fs from "node:fs";
import * as path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Baseline } from "../../core/src/contract.js";

export const BASELINE_WARN_BYTES = 50 * 1024 * 1024;
/** Above this the baseline is not saved at all (A5 size cap); the run still passes. */
export const BASELINE_MAX_BYTES = 200 * 1024 * 1024;

const HASH = /^(sha256:)?[0-9a-f]{64}$/;

/**
 * A5 interning: the same content hash appears once per test file that loads a module, so
 * every hash string is stored once in a table and referenced as "#<index>". Only exact
 * 64-hex strings (optionally "sha256:"-prefixed) are interned; "#"-strings never occur in a
 * baseline otherwise, and expand() rejects an out-of-range index.
 */
export function internHashes(baseline: unknown): { interned: 1; hashes: string[]; data: unknown } {
  const hashes: string[] = [];
  const index = new Map<string, number>();
  const walk = (v: unknown): unknown => {
    if (typeof v === "string" && HASH.test(v)) {
      let i = index.get(v);
      if (i === undefined) {
        i = hashes.push(v) - 1;
        index.set(v, i);
      }
      return `#${i}`;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object")
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return { interned: 1, hashes, data: walk(baseline) };
}

export function expandHashes(stored: unknown): unknown {
  const s = stored as { interned?: unknown; hashes?: unknown; data?: unknown };
  if (!s || s.interned !== 1 || !Array.isArray(s.hashes)) return stored; // plain baseline
  const hashes = s.hashes as string[];
  const walk = (v: unknown): unknown => {
    if (typeof v === "string" && /^#\d+$/.test(v)) {
      const h = hashes[Number(v.slice(1))];
      if (typeof h !== "string") throw new Error("corrupt interned baseline");
      return h;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object")
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(s.data);
}

export interface BaselineStore {
  /** The stored baseline as untrusted JSON (core.parseBaseline validates it), or null. */
  load(envKey: string): Promise<{ baseline: unknown; key: string } | null>;
  /** Saves the baseline; returns a warning to show in the receipt, or null. */
  save(envKey: string, baseline: Baseline): Promise<string | null>;
  invalidate(envKey: string): Promise<void>;
}

/** Interned, gzipped bytes; gz is null when the baseline is over the size cap. */
export function serializeBaseline(baseline: Baseline): {
  gz: Buffer | null;
  warning: string | null;
} {
  const json = Buffer.from(JSON.stringify(internHashes(baseline)));
  if (json.length > BASELINE_MAX_BYTES) {
    return {
      gz: null,
      warning: `baseline is ${(json.length / 1024 / 1024).toFixed(0)} MB, over the 200 MB cap; not saved`,
    };
  }
  const warning =
    json.length > BASELINE_WARN_BYTES
      ? `baseline is ${(json.length / 1024 / 1024).toFixed(1)} MB (over 50 MB); cache restore will be slow`
      : null;
  return { gz: gzipSync(json), warning };
}

export class LocalFolderStore implements BaselineStore {
  constructor(private readonly dir: string) {}

  private file(envKey: string): string {
    // envKey is a hex hash in practice; strip anything else so it cannot escape the folder.
    return path.join(this.dir, `ci-once-${envKey.replace(/[^A-Za-z0-9_-]/g, "_")}.json.gz`);
  }

  async load(envKey: string): Promise<{ baseline: unknown; key: string } | null> {
    const file = this.file(envKey);
    if (!fs.existsSync(file)) return null;
    return {
      baseline: expandHashes(JSON.parse(gunzipSync(fs.readFileSync(file)).toString("utf8"))),
      key: path.basename(file),
    };
  }

  async save(envKey: string, baseline: Baseline): Promise<string | null> {
    const { gz, warning } = serializeBaseline(baseline);
    if (!gz) return warning;
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = `${this.file(envKey)}.tmp`;
    fs.writeFileSync(tmp, gz);
    fs.renameSync(tmp, this.file(envKey)); // atomic, so a crash never leaves half a baseline
    return warning;
  }

  async invalidate(envKey: string): Promise<void> {
    fs.rmSync(this.file(envKey), { force: true });
  }
}

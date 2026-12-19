// BaselineStore on the GitHub Actions cache (add-on A5: one rolling baseline per envKey).
//
// Cache entries are immutable ("You cannot change the contents of an existing cache"), so a
// rolling key is a prefix: each trusted run saves `ci-once-v1-<envKey>-<runId>-<attempt>` and
// restores by the prefix `ci-once-v1-<envKey>-`, which returns the most recently created
// match. Older entries are pruned through the REST API when the token allows; never fatal.
// Source: github/docs content/actions/reference/workflows-and-actions/dependency-caching.md,
// read 2026-12-19. Scope: a run reads caches from its own branch and the default branch, and a
// PR run also from its base branch, so PRs see main's baseline (cross-branch reuse beyond
// that is not possible with the Actions cache).

import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

// Same shape as packages/runner/src/store.ts BaselineStore (structural, so this file stays
// testable without the runner).
export interface BaselineStore {
  load(envKey: string): Promise<{ baseline: unknown; key: string } | null>;
  /** Returns a warning for the receipt, or null. */
  save(envKey: string, baseline: unknown): Promise<string | null>;
  invalidate(envKey: string): Promise<void>;
}

export const KEY_VERSION = "ci-once-v1";
export const WARN_BYTES = 50 * 1024 * 1024;
export const MAX_BYTES = 200 * 1024 * 1024;

export function keyPrefix(envKey: string): string {
  return `${KEY_VERSION}-${envKey}-`;
}
export function saveKey(envKey: string, runId: number | string, attempt: number | string): string {
  return `${keyPrefix(envKey)}${runId}-${attempt}`;
}

export interface CacheApi {
  restoreCache(
    paths: string[],
    primaryKey: string,
    restoreKeys?: string[],
  ): Promise<string | undefined>;
  saveCache(paths: string[], key: string): Promise<number>;
}

export interface Pruner {
  /** Delete every cache entry whose key starts with prefix, except `keep`. Best effort. */
  prune(prefix: string, keep: string | null): Promise<void>;
}

export interface Log {
  info(m: string): void;
  warning(m: string): void;
  debug(m: string): void;
}

export function encode(baseline: unknown): Buffer {
  return gzipSync(Buffer.from(JSON.stringify(baseline), "utf8"));
}
export function decode(buf: Buffer): unknown {
  return JSON.parse(gunzipSync(buf).toString("utf8"));
}

export class ActionsCacheStore implements BaselineStore {
  private readonly file: string;
  constructor(
    private readonly cache: CacheApi,
    private readonly run: { id: number | string; attempt: number | string },
    private readonly log: Log,
    private readonly pruner: Pruner | null,
    dir: string = path.join(process.env.RUNNER_TEMP || os.tmpdir(), "ci-once-cache"),
  ) {
    // The path must be identical on save and restore: the cache version hashes it.
    this.file = path.join(dir, "baseline.json.gz");
  }

  async load(envKey: string) {
    mkdirSync(path.dirname(this.file), { recursive: true });
    rmSync(this.file, { force: true });
    const prefix = keyPrefix(envKey);
    const key = await this.cache.restoreCache(
      [this.file],
      saveKey(envKey, this.run.id, this.run.attempt),
      [prefix],
    );
    if (!key || !existsSync(this.file)) return null;
    this.log.debug(`ci-once: restored baseline cache ${key}`);
    return { baseline: decode(readFileSync(this.file)), key };
  }

  async save(envKey: string, baseline: unknown) {
    const buf = encode(baseline);
    let warning: string | null =
      buf.length > WARN_BYTES
        ? `baseline is ${(buf.length / 1048576).toFixed(1)} MB compressed (over 50 MB); restores will be slow`
        : null;
    if (buf.length > MAX_BYTES) return "baseline is over the 200 MB cap and was not saved";
    mkdirSync(path.dirname(this.file), { recursive: true });
    writeFileSync(this.file, buf);
    const key = saveKey(envKey, this.run.id, this.run.attempt);
    try {
      await this.cache.saveCache([this.file], key);
      this.log.info(`CI ONCE saved baseline as ${key} (${statSync(this.file).size} bytes)`);
    } catch (e) {
      // A save failure (e.g. key already reserved on a re-run) must never fail the job.
      warning = `could not save the baseline: ${String(e)}`;
      this.log.warning(`CI ONCE ${warning}`);
      return warning;
    }
    await this.pruner?.prune(keyPrefix(envKey), key).catch((e: unknown) => {
      this.log.debug(`ci-once: prune skipped: ${String(e)}`);
    });
    return warning;
  }

  async invalidate(envKey: string) {
    if (!this.pruner) {
      this.log.warning(
        "CI ONCE could not delete the invalid baseline (needs `actions: write`); it will be replaced on the next trusted run",
      );
      return;
    }
    await this.pruner.prune(keyPrefix(envKey), null).catch((e: unknown) => {
      this.log.warning(`CI ONCE could not delete the invalid baseline: ${String(e)}`);
    });
  }
}

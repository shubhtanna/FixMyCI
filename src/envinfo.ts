// EnvInfo for the envKey (PLAN 6.2, add-on A3: runner image included when known).

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { EnvInfo } from "../packages/core/src/contract.js";

export function nodeMajorMinor(version: string): string {
  const [maj, min] = version.replace(/^v/, "").split(".");
  return `${maj ?? "0"}.${min ?? "0"}`;
}

export function runnerImage(env: Record<string, string | undefined>): string | null {
  const os = env.ImageOS;
  const ver = env.ImageVersion;
  return os && ver ? `${os}/${ver}` : null;
}

/** Jest major from the project's installed jest package; "unknown" if not resolvable. */
export function jestMajor(root: string): string {
  try {
    const req = createRequire(path.join(root, "package.json"));
    const pkgPath = req.resolve("jest/package.json");
    const v = (JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: string }).version ?? "";
    return v.split(".")[0] || "unknown";
  } catch {
    return "unknown";
  }
}

export function envInfo(
  root: string,
  matrix: Record<string, unknown>,
  env: Record<string, string | undefined> = process.env,
): EnvInfo {
  return {
    os: process.platform,
    arch: process.arch,
    node: nodeMajorMinor(process.version),
    jest: jestMajor(root),
    runnerImage: runnerImage(env),
    matrix,
  };
}

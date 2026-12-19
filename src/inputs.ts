// Action inputs. All optional (B9). Pure parsing helpers plus a reader over @actions/core.

import { type Mode, parseMode } from "./event.js";

export interface Inputs {
  mode: Mode;
  testCommand: string;
  jestBin: string;
  workingDirectory: string;
  extraGlobalInputs: string[];
  matrix: Record<string, unknown>;
  matrixError: string | null;
  comment: boolean;
  githubToken: string;
}

export function splitList(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function parseMatrix(raw: string): {
  matrix: Record<string, unknown>;
  error: string | null;
} {
  const text = raw.trim();
  if (text === "" || text === "null") return { matrix: {}, error: null };
  try {
    const v: unknown = JSON.parse(text);
    if (v === null) return { matrix: {}, error: null };
    if (typeof v !== "object" || Array.isArray(v))
      return { matrix: {}, error: "matrix input is not a JSON object" };
    return { matrix: v as Record<string, unknown>, error: null };
  } catch {
    return {
      matrix: {},
      error: "matrix input is not valid JSON (pass the toJSON(matrix) expression)",
    };
  }
}

export function parseBool(raw: string): boolean {
  return ["true", "yes", "1", "on"].includes(raw.trim().toLowerCase());
}

export function readInputs(get: (name: string) => string): Inputs {
  const m = parseMatrix(get("matrix"));
  return {
    mode: parseMode(get("mode")),
    testCommand: get("test-command"),
    jestBin: get("jest-bin"),
    workingDirectory: get("working-directory") || ".",
    extraGlobalInputs: splitList(get("extra-global-inputs")),
    matrix: m.matrix,
    matrixError: m.error,
    comment: parseBool(get("comment")),
    githubToken: get("github-token"),
  };
}

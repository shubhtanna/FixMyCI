import * as path from "node:path";

// Pure helpers for deciding what a read or a connection means. Kept free of side effects
// so they can be unit-tested without loading Jest.

export interface Roots {
  projectRoot: string;
  /** Reads under these never count as inputs or taint (Node install, Jest cache). */
  ignoredRoots: string[];
}

export type ReadClass = "input" | "dependency" | "ignored" | "outside-root";

function isUnder(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function classifyRead(file: string, roots: Roots): ReadClass {
  const abs = path.resolve(file);
  // Dependencies are covered by the lockfile hash, wherever node_modules lives.
  if (abs.split(path.sep).includes("node_modules")) return "dependency";
  for (const r of roots.ignoredRoots) if (isUnder(abs, r)) return "ignored";
  if (isUnder(abs, roots.projectRoot)) {
    const rel = path.relative(roots.projectRoot, abs).split(path.sep);
    // CI ONCE's own working files are never inputs.
    if (rel[0] === ".ci-once" || rel[0] === ".git") return "ignored";
    return "input";
  }
  return "outside-root";
}

const SECRET_NAME = /(TOKEN|SECRET|KEY|PASSWORD|PASSWD|AUTH|CREDENTIAL|PRIVATE)/i;

export function isSecretLikeEnvKey(key: string): boolean {
  return SECRET_NAME.test(key);
}

export function isLoopback(host: string | undefined): boolean {
  if (host === undefined || host === "") return true; // Node defaults to localhost.
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  return h === "localhost" || h === "::1" || h.startsWith("127.") || h === "0.0.0.0" || h === "::";
}

// Packages whose file reads are compile-time work (type checking, transpiling), not test
// inputs. ts-jest's type checker reads every file in the program, which would otherwise make
// every test depend on every source file. Type-only dependencies are covered instead by
// core's static import widening. Anything not on this list is treated as a test input.
const TRANSFORM_PACKAGES = ["ts-jest", "typescript", "babel-jest", "@babel", "@swc", "esbuild"];

export type CallerKind = "user" | "transform" | "machinery";

/**
 * Classifies who caused a read or an env lookup, from a V8 stack trace:
 * - "user": project code (a test, a source file, a setup file) is on the stack;
 * - "transform": a transformer is on the stack and no project code is;
 * - "machinery": only Jest, Node or dependency code is on the stack.
 */
export function classifyStack(stack: string, projectRoot: string): CallerKind {
  let transform = false;
  for (const file of stackFiles(stack)) {
    const parts = file.split(/[\\/]/);
    const nm = parts.lastIndexOf("node_modules");
    if (nm >= 0) {
      const pkg = parts[nm + 1]?.startsWith("@") ? parts[nm + 1] : parts[nm + 1];
      const scoped = pkg?.startsWith("@") ? `${pkg}/${parts[nm + 2] ?? ""}` : pkg;
      if (TRANSFORM_PACKAGES.some((t) => t === pkg || t === scoped)) transform = true;
      continue;
    }
    if (isUserFile(file, projectRoot)) return "user";
  }
  return transform ? "transform" : "machinery";
}

function isUserFile(file: string, projectRoot: string): boolean {
  if (!path.isAbsolute(file)) return false;
  const rel = path.relative(projectRoot, file);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) return false;
  const first = rel.split(/[\\/]/)[0];
  return first !== ".ci-once" && first !== ".git";
}

/** File paths of the frames in a V8 stack, top first. */
export function stackFiles(stack: string): string[] {
  const out: string[] = [];
  for (const line of stack.split("\n")) {
    const m = /\(?((?:file:\/\/)?(?:\/|[A-Za-z]:\\)[^():]+(?::[^():]+)*?):\d+:\d+\)?\s*$/.exec(
      line.trim(),
    );
    if (m?.[1]) out.push(m[1].replace(/^file:\/\//, ""));
  }
  return out;
}

export function captureStack(): string {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 200;
  const holder: { stack?: string } = {};
  Error.captureStackTrace(holder);
  Error.stackTraceLimit = limit;
  return holder.stack ?? "";
}

// Turns the user's test command into one Jest invocation CI ONCE can reproduce exactly:
// env assignments, an optional config path and the flags to pass through. Anything that would
// change which tests run or how results are judged is refused with a reason (the Action then
// runs the user's command in full). Pure: package.json scripts are passed in.
//
// Real scripts this must handle (surveyed 2026-12-19): "jest --coverage --verbose",
// "jest --config ./scripts/jest/jest.config.js", "jest -c=jest.config.ts",
// "cross-env TZ=UTC jest", "node --experimental-vm-modules node_modules/jest/bin/jest.js".

export interface JestCommand {
  /** Env assignments from the command (`TZ=UTC jest`, `cross-env A=1 jest`). */
  env: Record<string, string>;
  /** Node flags from `node <flags> .../jest.js`, applied through NODE_OPTIONS. */
  nodeOptions: string[];
  /** `--config`/`-c` value as written (relative to the project root), or null. */
  config: string | null;
  /** Flags passed through to every Jest run CI ONCE makes. */
  args: string[];
  /** Coverage is collected: a selective run reports coverage for the files it ran only. */
  coverage: boolean;
  /** Stable text of everything above; part of the envKey so flag sets never share results. */
  signature: string;
}

export type ParseResult = { ok: true; command: JestCommand } | { ok: false; reason: string };

const HOOK_FIX =
  "set the Action's `test-command` to the Jest part (for example `npx jest`) and run the rest as its own step";

// Flags that change neither which tests run nor how a result is judged, or that change
// results uniformly (the signature keeps baselines apart). Booleans may be `--x=true|false`.
const BOOL_FLAGS = new Set([
  "--ci",
  "--verbose",
  "--silent",
  "--colors",
  "--no-colors",
  "--runInBand",
  "-i",
  "--detectOpenHandles",
  "--forceExit",
  "--logHeapUsage",
  "--cache",
  "--no-cache",
  "--errorOnDeprecated",
  "--useStderr",
  "--watchman",
  "--no-watchman",
  "--passWithNoTests",
  "--coverage",
  "--collectCoverage",
  "--no-coverage",
  "--expand",
  "--noStackTrace",
  "--detectLeaks",
  "--clearMocks",
  "--resetMocks",
  "--restoreMocks",
  "--resetModules",
  "--injectGlobals",
  "--bail",
  "-b",
]);
const VALUE_FLAGS = new Set([
  "--maxWorkers",
  "-w",
  "--testTimeout",
  "--maxConcurrency",
  "--workerIdleMemoryLimit",
  "--coverageProvider",
  "--coverageReporters",
  "--coverageDirectory",
  "--collectCoverageFrom",
  "--bail",
  "--seed",
]);
const COVERAGE_ON = new Set(["--coverage", "--collectCoverage"]);
// Node flags allowed in NODE_OPTIONS that ESM and memory-heavy Jest setups use.
const NODE_FLAG =
  /^--(experimental-vm-modules|expose-gc|no-warnings|experimental-import-meta-resolve|max-old-space-size=\d+|disable-warning=[\w-]+|unhandled-rejections=[a-z-]+|stack-size=\d+)$/;
const JEST_JS =
  /^(\.\/)?node_modules\/(\.bin\/jest|jest\/bin\/jest(\.js)?|jest-cli\/bin\/jest(\.js)?)$/;
const ENV_ASSIGN = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/;

/** Splits a command like a POSIX shell would for simple words; null if it uses shell syntax. */
export function tokenize(cmd: string): string[] | null {
  const out: string[] = [];
  let cur = "";
  let has = false;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i] as string;
    if (quote) {
      if (ch === quote) quote = null;
      else if (quote === '"' && (ch === "$" || ch === "`")) return null;
      else cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (/\s/.test(ch)) {
      if (has) out.push(cur);
      cur = "";
      has = false;
    } else if (/[;&|<>`$()\\*?{}]/.test(ch)) {
      return null; // operators, expansion, globs: not a single plain command
    } else {
      cur += ch;
      has = true;
    }
  }
  if (quote) return null;
  if (has) out.push(cur);
  return out;
}

type Scripts = Record<string, unknown>;

/**
 * Parses the test command. `scripts` is package.json `scripts`; `npm test`, `yarn <name>` and
 * `pnpm <name>` are followed into them (a few levels, for `"test": "npm run test:unit"`).
 */
export function parseTestCommand(command: string, scripts: Scripts | null): ParseResult {
  return parseAt(command, scripts ?? {}, 0, []);
}

function parseAt(command: string, scripts: Scripts, depth: number, extra: string[]): ParseResult {
  const tokens = tokenize(command.trim());
  if (tokens === null || tokens.length === 0)
    return fail(`test command is not a single plain command: "${command}"; ${HOOK_FIX}`);
  const script = scriptCall(tokens);
  if (script) {
    if (depth >= 4) return fail(`test scripts call each other too deeply: "${command}"`);
    if (script.error) return fail(script.error);
    const body = scripts[script.name];
    if (typeof body !== "string") return fail(`package.json has no "${script.name}" script to run`);
    for (const hook of [`pre${script.name}`, `post${script.name}`]) {
      if (typeof scripts[hook] === "string")
        return fail(
          `package.json has a "${hook}" script that \`${tokens.join(" ")}\` also runs; ${HOOK_FIX}`,
        );
    }
    return parseAt(body, scripts, depth + 1, [...script.rest, ...extra]);
  }
  return parseJest([...tokens, ...extra], command);
}

/** `npm test`, `npm run x -- a`, `yarn x a`, `pnpm run x a`; null if not a script call. */
function scriptCall(t: string[]): { name: string; rest: string[]; error?: string } | null {
  const [pm, a, b] = t;
  if (pm === "npm") {
    let name: string | undefined;
    let i: number;
    if (a === "test" || a === "t" || a === "tst") [name, i] = ["test", 2];
    else if ((a === "run" || a === "run-script") && b) [name, i] = [b, 3];
    else return null;
    const after = t.slice(i);
    if (after.length > 0 && after[0] !== "--")
      return {
        name,
        rest: [],
        error: `npm options in the test command are not supported: "${t.join(" ")}"`,
      };
    return { name, rest: after.slice(1) };
  }
  if (pm === "yarn" || pm === "pnpm") {
    if (!a || a === "jest" || a === "exec") return null; // a direct Jest call, parsed below
    if (a === "run") return b ? { name: b, rest: t.slice(3) } : null;
    if (a.startsWith("-")) return null;
    return { name: a, rest: t.slice(2) };
  }
  return null;
}

function parseJest(tokens: string[], original: string): ParseResult {
  const env: Record<string, string> = {};
  const nodeOptions: string[] = [];
  let i = 0;
  if (tokens[i] === "cross-env") i++;
  for (; i < tokens.length; i++) {
    const m = ENV_ASSIGN.exec(tokens[i] as string);
    if (!m) break;
    env[m[1] as string] = m[2] as string;
  }
  const t = tokens.slice(i);
  let start = -1;
  if (t[0] === "jest" || JEST_JS.test(t[0] ?? "")) start = 1;
  else if ((t[0] === "npx" || t[0] === "yarn" || t[0] === "pnpm") && t[1] === "jest") start = 2;
  else if ((t[0] === "pnpm" || t[0] === "npm") && t[1] === "exec" && t[2] === "jest") start = 3;
  else if (t[0] === "node") {
    let j = 1;
    for (; j < t.length && (t[j] as string).startsWith("--"); j++) {
      if (!NODE_FLAG.test(t[j] as string))
        return fail(`node flag "${t[j]}" in the test command is not supported`);
      nodeOptions.push(t[j] as string);
    }
    if (JEST_JS.test(t[j] ?? "")) start = j + 1;
  }
  if (start < 0) return fail(`test command does not run Jest directly: "${original}"; ${HOOK_FIX}`);

  let config: string | null = null;
  let coverage = false;
  const args: string[] = [];
  const rest = t.slice(start);
  for (let k = 0; k < rest.length; k++) {
    const tok = rest[k] as string;
    if (tok === "--") continue;
    const eq = tok.indexOf("=");
    const name = tok.startsWith("-") && eq > 0 ? tok.slice(0, eq) : tok;
    const inline = tok.startsWith("-") && eq > 0 ? tok.slice(eq + 1) : null;
    if (name === "--config" || name === "-c") {
      const v = inline ?? rest[++k];
      if (!v) return fail(`${name} needs a value`);
      if (v.trim().startsWith("{"))
        return fail("a JSON --config is not supported; use a config file");
      config = v;
      continue;
    }
    if (name === "--ci") continue; // CI ONCE always passes --ci
    const boolOnly = BOOL_FLAGS.has(name) && !VALUE_FLAGS.has(name);
    if (boolOnly) {
      if (inline !== null && inline !== "true" && inline !== "false")
        return fail(`unexpected value in "${tok}"`);
      if (COVERAGE_ON.has(name) && inline !== "false") coverage = true;
      if (name === "--no-coverage" || (COVERAGE_ON.has(name) && inline === "false"))
        coverage = false;
      args.push(tok);
      continue;
    }
    if (VALUE_FLAGS.has(name)) {
      if (inline !== null) args.push(tok);
      else if (
        name === "--bail" &&
        (rest[k + 1] === undefined || !/^\d+$/.test(rest[k + 1] as string))
      )
        args.push(tok); // `--bail` alone is the boolean form
      else {
        const v = rest[++k];
        if (v === undefined) return fail(`${name} needs a value`);
        args.push(tok, v);
      }
      continue;
    }
    return fail(
      tok.startsWith("-")
        ? `Jest flag "${tok}" changes which tests run or how results are judged, so CI ONCE cannot select safely with it`
        : `the test command limits Jest to "${tok}", so CI ONCE cannot select safely with it`,
    );
  }
  const signature = JSON.stringify({ env: sortObj(env), nodeOptions, config, args });
  return { ok: true, command: { env, nodeOptions, config, args, coverage, signature } };
}

function sortObj(o: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
}

function fail(reason: string): ParseResult {
  return { ok: false, reason };
}

// Loaded with `node --require` (through NODE_OPTIONS) into the Jest process and its workers on
// trusted recording runs. It must load before Jest does: graceful-fs copies `fs` functions at
// load time, so later patches would never see Jest's own module reads.
//
// Modules are imported with `import x = require()` so the patches land on the real module
// objects; `import * as` would compile to a copy under esModuleInterop.
//
// It only observes. Nothing is blocked or changed, so a test behaves exactly as it would
// without CI ONCE.

import childProcess = require("node:child_process");
import diagnosticsChannel = require("node:diagnostics_channel");
import dgram = require("node:dgram");
import fs = require("node:fs");
import net = require("node:net");
import path = require("node:path");
import vm = require("node:vm");
import workerThreads = require("node:worker_threads");

import { captureStack, classifyRead, classifyStack, isLoopback, type Roots } from "./classify";
import type { Taint } from "./record";
import { type ActiveFile, type RecorderState, STATE_KEY } from "./state";

function rootsFromEnv(): Roots {
  const projectRoot = path.resolve(process.env.CI_ONCE_PROJECT_ROOT ?? process.cwd());
  const nodeInstall = path.resolve(path.dirname(process.execPath), "..");
  const extra = (process.env.CI_ONCE_IGNORED_ROOTS ?? "")
    .split(path.delimiter)
    .filter((p) => p !== "")
    .map((p) => path.resolve(p));
  return { projectRoot, ignoredRoots: [nodeInstall, ...extra] };
}

function install(): RecorderState {
  const state: RecorderState = {
    roots: rootsFromEnv(),
    current: null,
    ownedPorts: new Set(),
    begin(testPath) {
      state.current = { testPath, reads: new Set(), listedDirs: new Set(), taints: [] };
    },
    end() {
      const done = state.current;
      state.current = null;
      return done;
    },
  };

  const taint = (kind: Taint["kind"], detail: string): void => {
    const cur = state.current;
    if (cur && !cur.taints.some((t) => t.kind === kind && t.detail === detail)) {
      cur.taints.push({ kind, detail });
    }
  };

  const noteRead = (p: unknown): void => {
    const cur = state.current;
    if (!cur) return;
    const file = toPath(p);
    if (file === null) return;
    const cls = classifyRead(file, state.roots);
    if (cls !== "input" && cls !== "outside-root") return;
    const abs = path.resolve(file);
    if (cls === "input" && cur.reads.has(abs)) return;
    const caller = classifyStack(captureStack(), state.roots.projectRoot);
    if (cls === "input") {
      // Jest loading a module, a snapshot or a fixture read by the test: an input. A
      // transformer reading files for type checking: not one (see classifyStack).
      if (caller !== "transform") cur.reads.add(abs);
    } else if (caller === "user") {
      // Outside-root reads by Jest's own tooling (libc detection and similar) are not the
      // test's doing; a read the test or its code asked for is.
      taint("outside-root-read", abs);
    }
  };

  const noteList = (p: unknown): void => {
    const cur = state.current;
    if (!cur) return;
    const dir = toPath(p);
    if (dir === null) return;
    const cls = classifyRead(dir, state.roots);
    if (cls !== "input" && cls !== "outside-root") return;
    const caller = classifyStack(captureStack(), state.roots.projectRoot);
    if (cls === "input" && caller !== "transform") cur.listedDirs.add(path.resolve(dir));
    else if (cls === "outside-root" && caller === "user")
      taint("outside-root-read", `${path.resolve(dir)} (listing)`);
  };

  // --- file reads -------------------------------------------------------------------------
  wrap(fs, "readFileSync", (args) => noteRead(args[0]));
  wrap(fs, "readFile", (args) => noteRead(args[0]));
  wrap(fs, "openSync", (args) => noteRead(args[0]));
  wrap(fs, "open", (args) => noteRead(args[0]));
  wrap(fs, "createReadStream", (args) => noteRead(args[0]));
  wrap(fs.promises, "readFile", (args) => noteRead(args[0]));
  wrap(fs.promises, "open", (args) => noteRead(args[0]));
  wrap(fs, "readdirSync", (args) => noteList(args[0]));
  wrap(fs, "readdir", (args) => noteList(args[0]));
  wrap(fs, "opendirSync", (args) => noteList(args[0]));
  wrap(fs, "opendir", (args) => noteList(args[0]));
  wrap(fs.promises, "readdir", (args) => noteList(args[0]));
  wrap(fs.promises, "opendir", (args) => noteList(args[0]));

  // --- module execution -------------------------------------------------------------------
  // Reads alone miss modules: ts-jest hands Jest the source of every dependency it compiled,
  // so Jest never reads them itself. Every module Jest runs is compiled through node:vm under
  // its own filename (compileFunction for CommonJS in Jest 30, Script in Jest 29,
  // SourceTextModule for native ESM), so that is where loads are recorded.
  const noteModule = (options: unknown): void => {
    const cur = state.current;
    if (!cur || options === null || typeof options !== "object") return;
    const file =
      (options as { filename?: unknown; identifier?: unknown }).filename ??
      (options as { identifier?: unknown }).identifier;
    if (typeof file !== "string") return;
    const p = file.startsWith("file://") ? decodeURIComponent(new URL(file).pathname) : file;
    if (!path.isAbsolute(p)) return;
    if (classifyRead(p, state.roots) === "input") cur.reads.add(path.resolve(p));
  };
  wrap(vm, "compileFunction", (args) => noteModule(args[2]));
  const OriginalScript = vm.Script;
  class RecordedScript extends OriginalScript {
    constructor(code: string, options?: vm.ScriptOptions | string) {
      noteModule(typeof options === "string" ? { filename: options } : options);
      super(code, options as vm.ScriptOptions);
    }
  }
  setProp(vm, "Script", RecordedScript);
  const vmModules = vm as unknown as Record<string, unknown>;
  if (typeof vmModules.SourceTextModule === "function") {
    const OriginalModule = vmModules.SourceTextModule as new (
      code: string,
      options?: object,
    ) => object;
    class RecordedModule extends OriginalModule {
      constructor(code: string, options?: object) {
        noteModule(options);
        super(code, options);
      }
    }
    setProp(vm, "SourceTextModule", RecordedModule);
  }

  // --- processes and threads -------------------------------------------------------------
  for (const fn of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) {
    wrap(childProcess, fn, (args) => taint("child-process", `${fn} ${String(args[0])}`));
  }
  const OriginalWorker = workerThreads.Worker;
  class RecordedWorker extends OriginalWorker {
    constructor(...args: ConstructorParameters<typeof OriginalWorker>) {
      taint("worker-thread", String(args[0]));
      super(...args);
    }
  }
  setProp(workerThreads, "Worker", RecordedWorker);

  // --- network ----------------------------------------------------------------------------
  // Every TCP client (http, https, tls, fetch through undici) ends in Socket#connect.
  const seen = new WeakSet<object>();
  const origConnect = net.Socket.prototype.connect as (...a: unknown[]) => net.Socket;
  net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
    seen.add(this);
    const target = connectTarget(args);
    // A connection to a server this same process is listening on (supertest and similar)
    // depends only on recorded code, so it does not taint. Anything else does.
    if (
      !(target.port !== undefined && isLoopback(target.host) && state.ownedPorts.has(target.port))
    ) {
      taint("network", target.path ?? `${target.host ?? "localhost"}:${target.port ?? "?"}`);
    }
    return origConnect.apply(this, args);
  } as typeof net.Socket.prototype.connect;

  // Backstop: Node announces every client socket on this documented channel. A socket that
  // never went through the patched connect (some future internal path) still taints.
  diagnosticsChannel.subscribe("net.client.socket", (msg) => {
    const socket = (msg as { socket?: object }).socket;
    if (!socket) return;
    // Node publishes just before it calls connect, so check once that call has happened.
    process.nextTick(() => {
      if (!seen.has(socket)) taint("network", "client socket (target unknown)");
    });
  });

  const origListen = net.Server.prototype.listen as (...a: unknown[]) => net.Server;
  net.Server.prototype.listen = function (this: net.Server, ...args: unknown[]) {
    this.once("listening", () => {
      const addr = this.address();
      if (addr && typeof addr === "object") {
        state.ownedPorts.add(addr.port);
        this.once("close", () => state.ownedPorts.delete(addr.port));
      }
    });
    return origListen.apply(this, args);
  } as typeof net.Server.prototype.listen;

  wrap(dgram, "createSocket", () => taint("network", "udp socket"));

  (globalThis as Record<symbol, unknown>)[STATE_KEY] = state;
  return state;
}

function toPath(p: unknown): string | null {
  if (typeof p === "string") return p;
  if (p instanceof URL) return p.protocol === "file:" ? decodeURIComponent(p.pathname) : null;
  if (Buffer.isBuffer(p)) return p.toString();
  return null; // A file descriptor: the open() that produced it was already recorded.
}

function connectTarget(args: unknown[]): { host?: string; port?: number; path?: string } {
  const [first, second] = args as [unknown, unknown];
  const opts = Array.isArray(first) ? first[0] : first; // Node passes normalized [options, cb].
  if (opts !== null && typeof opts === "object") {
    const o = opts as { host?: string; port?: number | string; path?: string };
    if (typeof o.path === "string") return { path: `unix:${o.path}` };
    const port = o.port === undefined ? undefined : Number(o.port);
    return {
      ...(o.host !== undefined ? { host: o.host } : {}),
      ...(port !== undefined ? { port } : {}),
    };
  }
  if (typeof first === "number" || typeof first === "string") {
    if (typeof first === "string" && Number.isNaN(Number(first))) return { path: `unix:${first}` };
    return { port: Number(first), ...(typeof second === "string" ? { host: second } : {}) };
  }
  return {};
}

function setProp(target: object, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
}

/** Replaces target[key] with a function that calls `before` and then the original. */
function wrap(target: object, key: string, before: (args: unknown[]) => void): void {
  const original = (target as Record<string, unknown>)[key];
  if (typeof original !== "function") return;
  const fn = original as (...a: unknown[]) => unknown;
  const wrapped = function (this: unknown, ...args: unknown[]) {
    try {
      before(args);
    } catch {
      // Recording must never change behaviour; a recorder bug only loses data, and a file
      // with lost data is caught by the "not attached" check at teardown.
    }
    return fn.apply(this, args);
  };
  // Keep util.promisify.custom and other own properties (fs.read has some).
  for (const k of Reflect.ownKeys(fn)) {
    if (k === "length" || k === "name" || k === "prototype") continue;
    const d = Object.getOwnPropertyDescriptor(fn, k);
    if (d) Object.defineProperty(wrapped, k, d);
  }
  setProp(target, key, wrapped);
}

const existing = (globalThis as Record<symbol, unknown>)[STATE_KEY] as RecorderState | undefined;
export const recorder: RecorderState = existing ?? install();

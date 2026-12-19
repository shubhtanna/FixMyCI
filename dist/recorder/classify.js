"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.classifyRead = classifyRead;
exports.isSecretLikeEnvKey = isSecretLikeEnvKey;
exports.isLoopback = isLoopback;
exports.classifyStack = classifyStack;
exports.stackFiles = stackFiles;
exports.captureStack = captureStack;
const path = __importStar(require("node:path"));
function isUnder(child, parent) {
    const rel = path.relative(parent, child);
    return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
function classifyRead(file, roots) {
    const abs = path.resolve(file);
    // Dependencies are covered by the lockfile hash, wherever node_modules lives.
    if (abs.split(path.sep).includes("node_modules"))
        return "dependency";
    for (const r of roots.ignoredRoots)
        if (isUnder(abs, r))
            return "ignored";
    if (isUnder(abs, roots.projectRoot)) {
        const rel = path.relative(roots.projectRoot, abs).split(path.sep);
        // CI ONCE's own working files are never inputs.
        if (rel[0] === ".ci-once" || rel[0] === ".git")
            return "ignored";
        return "input";
    }
    return "outside-root";
}
const SECRET_NAME = /(TOKEN|SECRET|KEY|PASSWORD|PASSWD|AUTH|CREDENTIAL|PRIVATE)/i;
function isSecretLikeEnvKey(key) {
    return SECRET_NAME.test(key);
}
function isLoopback(host) {
    if (host === undefined || host === "")
        return true; // Node defaults to localhost.
    const h = host.replace(/^\[|\]$/g, "").toLowerCase();
    return h === "localhost" || h === "::1" || h.startsWith("127.") || h === "0.0.0.0" || h === "::";
}
// Packages whose file reads are compile-time work (type checking, transpiling), not test
// inputs. ts-jest's type checker reads every file in the program, which would otherwise make
// every test depend on every source file. Type-only dependencies are covered instead by
// core's static import widening. Anything not on this list is treated as a test input.
const TRANSFORM_PACKAGES = ["ts-jest", "typescript", "babel-jest", "@babel", "@swc", "esbuild"];
/**
 * Classifies who caused a read or an env lookup, from a V8 stack trace:
 * - "user": project code (a test, a source file, a setup file) is on the stack;
 * - "transform": a transformer is on the stack and no project code is;
 * - "machinery": only Jest, Node or dependency code is on the stack.
 */
function classifyStack(stack, projectRoot) {
    let transform = false;
    for (const file of stackFiles(stack)) {
        const parts = file.split(/[\\/]/);
        const nm = parts.lastIndexOf("node_modules");
        if (nm >= 0) {
            const pkg = parts[nm + 1]?.startsWith("@") ? parts[nm + 1] : parts[nm + 1];
            const scoped = pkg?.startsWith("@") ? `${pkg}/${parts[nm + 2] ?? ""}` : pkg;
            if (TRANSFORM_PACKAGES.some((t) => t === pkg || t === scoped))
                transform = true;
            continue;
        }
        if (isUserFile(file, projectRoot))
            return "user";
    }
    return transform ? "transform" : "machinery";
}
function isUserFile(file, projectRoot) {
    if (!path.isAbsolute(file))
        return false;
    const rel = path.relative(projectRoot, file);
    if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel))
        return false;
    const first = rel.split(/[\\/]/)[0];
    return first !== ".ci-once" && first !== ".git";
}
/** File paths of the frames in a V8 stack, top first. */
function stackFiles(stack) {
    const out = [];
    for (const line of stack.split("\n")) {
        const m = /\(?((?:file:\/\/)?(?:\/|[A-Za-z]:\\)[^():]+(?::[^():]+)*?):\d+:\d+\)?\s*$/.exec(line.trim());
        if (m?.[1])
            out.push(m[1].replace(/^file:\/\//, ""));
    }
    return out;
}
function captureStack() {
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 200;
    const holder = {};
    Error.captureStackTrace(holder);
    Error.stackTraceLimit = limit;
    return holder.stack ?? "";
}

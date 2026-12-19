"use strict";
// A Jest test environment that wraps the project's own environment on recording runs. It marks
// where each test file starts and ends for the preload, and records which process.env keys the
// test read. The generated recording config points `testEnvironment` here and passes the
// project's environment in CI_ONCE_BASE_ENV, so the test still runs in node, jsdom or whatever
// the project uses.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const classify_1 = require("./classify");
const record_1 = require("./record");
const state_1 = require("./state");
function loadBase() {
    const spec = process.env.CI_ONCE_BASE_ENV;
    if (!spec)
        throw new Error("CI ONCE: CI_ONCE_BASE_ENV is not set");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(spec);
    const ctor = (mod.TestEnvironment ?? mod.default ?? mod);
    if (typeof ctor !== "function")
        throw new Error(`CI ONCE: ${spec} does not export an environment`);
    return ctor;
}
const Base = loadBase();
// Set by CI ONCE itself; never inputs to a test.
const OWN_KEYS = /^(CI_ONCE_|NODE_OPTIONS$)/;
class RecordingEnvironment extends Base {
    ciOnce;
    constructor(config, context) {
        super(config, context);
        const recorder = globalThis[state_1.STATE_KEY];
        this.ciOnce = {
            testPath: context.testPath,
            envKeys: new Set(),
            written: new Set(),
            enumerated: false,
            recorder,
        };
        recorder?.begin(context.testPath);
        this.global.process.env = this.recordingEnv(this.global.process.env);
    }
    recordingEnv(env) {
        const s = this.ciOnce;
        const root = s.recorder?.roots.projectRoot ?? process.cwd();
        const checks = new Map();
        const read = (key) => {
            // A key the test set itself before reading has a value the test chose.
            if (typeof key !== "string" || s.envKeys.has(key) || s.written.has(key) || OWN_KEYS.test(key))
                return;
            // Jest's own setup reads dozens of keys (CI detection, colour support). Only reads with
            // project code on the stack are the test's inputs. After many machinery-only reads of
            // one key, stop paying for stack traces and count it, to stay conservative.
            const n = (checks.get(key) ?? 0) + 1;
            checks.set(key, n);
            if (n > 200 || (0, classify_1.classifyStack)((0, classify_1.captureStack)(), root) === "user")
                s.envKeys.add(key);
        };
        return new Proxy(env, {
            get(t, k) {
                read(k);
                return Reflect.get(t, k);
            },
            has(t, k) {
                read(k);
                return Reflect.has(t, k);
            },
            getOwnPropertyDescriptor(t, k) {
                read(k);
                return Reflect.getOwnPropertyDescriptor(t, k);
            },
            set(t, k, v) {
                if (typeof k === "string")
                    s.written.add(k);
                return Reflect.set(t, k, v);
            },
            deleteProperty(t, k) {
                if (typeof k === "string")
                    s.written.add(k);
                return Reflect.deleteProperty(t, k);
            },
            ownKeys(t) {
                s.enumerated = true;
                return Reflect.ownKeys(t);
            },
        });
    }
    async teardown() {
        const s = this.ciOnce;
        const active = s.recorder?.end() ?? null;
        const taints = active ? [...active.taints] : [];
        if (!active || active.testPath !== s.testPath) {
            taints.push({ kind: "recorder-not-attached", detail: "the preload did not see this file" });
        }
        for (const k of s.envKeys)
            if ((0, classify_1.isSecretLikeEnvKey)(k))
                taints.push({ kind: "secret-env", detail: k });
        const record = {
            format: record_1.RECORD_FORMAT,
            testPath: s.testPath,
            reads: active ? [...active.reads].sort() : [],
            listedDirs: active ? [...active.listedDirs].sort() : [],
            envKeys: [...s.envKeys].sort(),
            envEnumerated: s.enumerated,
            taints,
        };
        writeRecord(record);
        await super.teardown();
    }
}
function writeRecord(record) {
    const dir = process.env.CI_ONCE_RECORD_DIR;
    if (!dir)
        return;
    fs.mkdirSync(dir, { recursive: true });
    const name = crypto.createHash("sha256").update(record.testPath).digest("hex").slice(0, 32);
    fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(record));
}
module.exports = RecordingEnvironment;

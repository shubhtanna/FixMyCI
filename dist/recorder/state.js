"use strict";
// Shared between the preload (which owns the state) and the environment (which only finds it).
// Importing this module has no side effects.
Object.defineProperty(exports, "__esModule", { value: true });
exports.STATE_KEY = void 0;
exports.STATE_KEY = Symbol.for("ci-once.recorder");

// Public surface of the runner, used by the Action layer (src/).

// Re-exported for the Action layer; the implementation lives in core.
export { createRepoView } from "../../core/src/index.js";
export { createJestDriver, defaultRecorderDir, type JestDriver } from "./driver.js";
export { type ExecFn, type ExecOptions, type ExecResult, spawnExec } from "./exec.js";
export { UnsupportedConfigError } from "./jest-config.js";
export { type RunDeps, type RunOptions, type RunResult, runOnce } from "./orchestrator.js";
export { LINUX_RATE_USD_PER_MIN, PROOF_ARTIFACT, renderReceipt } from "./receipt.js";
export {
  type BaselineStore,
  expandHashes,
  internHashes,
  LocalFolderStore,
  serializeBaseline,
} from "./store.js";

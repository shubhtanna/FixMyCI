// CI ONCE core: pure selection logic. See contract.ts for the interfaces.
import { buildBaseline } from "./baseline.js";
import type { CoreApi } from "./contract.js";
import { computeEnvKey } from "./env.js";
import { parseBaseline } from "./schema.js";
import { select } from "./select.js";

export {
  buildBaseline,
  buildFileRecord,
  FLAKY_CLEAN_STREAK,
  parentDir,
  toRel,
} from "./baseline.js";
export * from "./contract.js";
export { type DetectArgs, detectUnsupported } from "./detect.js";
export {
  changedEnvKeys,
  computeEnvKey,
  isSecretLikeEnvKey,
  RAW_ENV_KEYS,
  recordEnv,
  recordEnvValue,
  UNSET,
} from "./env.js";
export { type FingerprintParts, fingerprint } from "./fingerprint.js";
export { canonicalJson, sha256 } from "./hash.js";
export { staticClosure } from "./imports.js";
export {
  type JestCommand,
  type ParseResult,
  parseTestCommand,
  tokenize,
} from "./jest-command.js";
export { jestConfigReferencedFiles } from "./jestconfig.js";
export { isNondeterministicSource, scanNondeterminism } from "./nondeterminism.js";
export {
  createMemoryRepoView,
  createRepoView,
  GLOBAL_PATTERNS,
  type RepoViewOptions,
} from "./repo.js";
export { BaselineSchema, parseBaseline } from "./schema.js";
export {
  BASELINE_TTL_MS,
  MAX_REUSES,
  NONDETERMINISTIC_TTL_MS,
  pickSample,
  select,
} from "./select.js";

export const core: CoreApi = { computeEnvKey, select, buildBaseline, parseBaseline };

// The shape of one test file's record, written by the environment at teardown. Paths are
// absolute here; core makes them repo-relative and hashes them.

export const RECORD_FORMAT = 1;

export type TaintKind =
  | "child-process"
  | "worker-thread"
  | "network"
  | "outside-root-read"
  | "secret-env"
  | "recorder-not-attached";

export interface Taint {
  kind: TaintKind;
  detail: string;
}

export interface FileRecord {
  format: typeof RECORD_FORMAT;
  testPath: string;
  /** Every file read while this test file ran: modules Jest loaded, fixtures, snapshots. */
  reads: string[];
  /** Directories listed with readdir/opendir; their listings become inputs. */
  listedDirs: string[];
  /** Environment keys the test read through process.env, with or without a value. */
  envKeys: string[];
  /** True if the test listed every env key (Object.keys(process.env) and the like). */
  envEnumerated: boolean;
  taints: Taint[];
}

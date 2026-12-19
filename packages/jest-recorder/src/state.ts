// Shared between the preload (which owns the state) and the environment (which only finds it).
// Importing this module has no side effects.

import type { Roots } from "./classify";
import type { Taint } from "./record";

export interface ActiveFile {
  testPath: string;
  reads: Set<string>;
  listedDirs: Set<string>;
  taints: Taint[];
}

export interface RecorderState {
  roots: Roots;
  current: ActiveFile | null;
  ownedPorts: Set<number>;
  begin(testPath: string): void;
  end(): ActiveFile | null;
}

export const STATE_KEY = Symbol.for("ci-once.recorder");

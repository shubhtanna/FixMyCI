// Event handling (PLAN 6.9, add-on B7). Pure: takes the event name and payload.
// Trust boundary: only a push to the default branch may write a baseline. Pull requests
// (forks too), merge_group, schedule and workflow_dispatch read only. pull_request_target is
// never supported: it runs PR code with a write token.

export type Mode = "shadow" | "enforce" | "full" | "audit";
const MODES: readonly Mode[] = ["shadow", "enforce", "full", "audit"];

export function parseMode(raw: string): Mode {
  const m = raw.trim().toLowerCase() || "shadow";
  if ((MODES as readonly string[]).includes(m)) return m as Mode;
  throw new Error(`Unknown mode "${raw}": use shadow, enforce, full or audit`);
}

export interface EventInfo {
  eventName: string;
  defaultBranch: string | null;
  branch: string | null;
  trusted: boolean;
  forceFull: boolean;
  forceFullReason: string | null;
  prNumber: number | null;
  /** Non-null when the event must not be handled at all (runs the test command as is). */
  unsupported: string | null;
}

interface Payload {
  repository?: { default_branch?: string };
  pull_request?: { number?: number; labels?: { name?: string }[] };
  head_commit?: { message?: string } | null;
  commits?: { message?: string }[];
}

export const FULL_LABEL = "ci-once:full";

export function readEvent(eventName: string, ref: string, payload: unknown, mode: Mode): EventInfo {
  const p = (payload ?? {}) as Payload;
  const defaultBranch = p.repository?.default_branch ?? null;
  const branch = ref.startsWith("refs/heads/") ? ref.slice("refs/heads/".length) : null;
  const prNumber = p.pull_request?.number ?? null;
  const trusted = eventName === "push" && defaultBranch !== null && branch === defaultBranch;

  let forceFullReason: string | null = null;
  if (mode === "full") forceFullReason = "mode: full";
  else if (p.pull_request?.labels?.some((l) => l.name === FULL_LABEL))
    forceFullReason = `PR label ${FULL_LABEL}`;
  else if ((p.head_commit?.message ?? "").includes("[ci full]"))
    forceFullReason = "[ci full] in the commit message";

  const unsupported =
    eventName === "pull_request_target"
      ? "pull_request_target is not supported (it runs PR code with a write token): running your test command"
      : null;

  return {
    eventName,
    defaultBranch,
    branch,
    trusted,
    forceFull: forceFullReason !== null,
    forceFullReason,
    prNumber,
    unsupported,
  };
}

/** Enforce mode quietly re-runs about 5% of reusable files (A4); other modes run everything. */
export function sampleRateFor(mode: Mode): number {
  return mode === "enforce" ? 0.05 : 0;
}

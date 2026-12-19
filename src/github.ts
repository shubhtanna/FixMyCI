// The GitHub side effects: cache store factory, outputs, job summary, artifact, PR comment.
// Thin adapters over @actions/*; the logic they call is unit-tested in cache-store.ts and
// publish.ts.

import { existsSync } from "node:fs";
import path from "node:path";
import { DefaultArtifactClient } from "@actions/artifact";
import * as cache from "@actions/cache";
import * as core from "@actions/core";
import * as github from "@actions/github";
import type { RunReport } from "../packages/core/src/contract.js";
import { LocalFolderStore } from "../packages/runner/src/store.js";
import { ActionsCacheStore, type BaselineStore, type Pruner } from "./cache-store.js";
import { basicReceipt, outputsFor, upsertComment } from "./publish.js";

const log = { info: core.info, warning: core.warning, debug: core.debug };

function repoParts(): { owner: string; repo: string } | null {
  const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? "").split("/");
  return owner && repo ? { owner, repo } : null;
}

function makePruner(token: string): Pruner | null {
  const rp = repoParts();
  if (!token || !rp) return null;
  const octokit = github.getOctokit(token);
  return {
    async prune(prefix, keep) {
      const res = await octokit.request("GET /repos/{owner}/{repo}/actions/caches", {
        ...rp,
        key: prefix,
        per_page: 100,
      });
      const entries =
        (res.data as { actions_caches?: { id?: number; key?: string }[] }).actions_caches ?? [];
      for (const c of entries) {
        if (c.id === undefined || !c.key?.startsWith(prefix) || c.key === keep) continue;
        await octokit.request("DELETE /repos/{owner}/{repo}/actions/caches/{cache_id}", {
          ...rp,
          cache_id: c.id,
        });
        core.debug(`ci-once: pruned old baseline cache ${c.key}`);
      }
    },
  };
}

export function makeStore(token: string): BaselineStore {
  const local = process.env.CI_ONCE_LOCAL_CACHE_DIR;
  if (local) return new LocalFolderStore(local);
  return new ActionsCacheStore(
    cache,
    { id: process.env.GITHUB_RUN_ID ?? "0", attempt: process.env.GITHUB_RUN_ATTEMPT ?? "1" },
    log,
    makePruner(token),
  );
}

export interface PublishCtx {
  root: string;
  wantComment: boolean;
  token: string;
  prNumber: number | null;
  /** Receipt markdown from the runner, when it rendered one. */
  receipt?: string | null;
}

export async function publish(report: RunReport, ctx: PublishCtx): Promise<void> {
  for (const [k, v] of Object.entries(outputsFor(report))) core.setOutput(k, v);

  let proofUrl: string | null = null;
  const outDir = path.join(ctx.root, ".ci-once");
  const files = ["proof.json", "report.json"]
    .map((f) => path.join(outDir, f))
    .filter((f) => existsSync(f));
  if (files.length > 0 && process.env.ACTIONS_RUNTIME_TOKEN) {
    try {
      const up = await new DefaultArtifactClient().uploadArtifact("ci-once-proof", files, outDir, {
        retentionDays: 30,
      });
      const { GITHUB_SERVER_URL: s, GITHUB_REPOSITORY: r, GITHUB_RUN_ID: id } = process.env;
      if (up.id && s && r && id) proofUrl = `${s}/${r}/actions/runs/${id}/artifacts/${up.id}`;
    } catch (e) {
      core.warning(`CI ONCE could not upload the proof artifact: ${String(e)}`);
    }
  }

  // Not receipt.md from disk: after a fail-safe it could be a stale file from a crashed run.
  const receipt = ctx.receipt ?? basicReceipt(report, proofUrl);
  const withProof =
    proofUrl && !receipt.includes(proofUrl)
      ? `${receipt}\n\nProof: [ci-once-proof](${proofUrl})`
      : receipt;
  if (process.env.GITHUB_STEP_SUMMARY) await core.summary.addRaw(withProof, true).write();
  else core.info(withProof);

  const rp = repoParts();
  if (ctx.wantComment && ctx.prNumber !== null && ctx.token && rp) {
    const octokit = github.getOctokit(ctx.token);
    const issue = { ...rp, issue_number: ctx.prNumber };
    try {
      const how = await upsertComment(
        {
          list: async () =>
            (await octokit.rest.issues.listComments({ ...issue, per_page: 100 })).data,
          create: async (body) => {
            await octokit.rest.issues.createComment({ ...issue, body });
          },
          update: async (id, body) => {
            await octokit.rest.issues.updateComment({ ...rp, comment_id: id, body });
          },
        },
        withProof,
      );
      core.debug(`ci-once: PR comment ${how}`);
    } catch (e) {
      // Fork PRs get a read-only token: say so, never fail.
      core.warning(
        `CI ONCE could not post the PR comment (needs pull-requests: write): ${String(e)}`,
      );
    }
  }
}

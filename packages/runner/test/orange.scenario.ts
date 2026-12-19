// Phase 4 exit scenarios on a temp copy of demo/orange (slow: spawns real Jest).
// Run: npx vitest run -c packages/runner/test/scenario.vitest.config.ts
import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { it } from "vitest";
import { core } from "../../core/src/index.js";
import type { RunOptions } from "../src/index.js";
import { LocalFolderStore, runOnce, spawnExec } from "../src/index.js";

const SRC = "/home/user/FixMyCI/demo/orange";
const WORK = "/tmp/claude-0/s/240392200594/scratchpad/scen/orange";
const OUT = "/tmp/claude-0/s/240392200594/scratchpad/scen/out";

it("orange phase 4 scenarios", async () => {
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(WORK, { recursive: true });
  execSync(
    `cd ${SRC} && tar cf - --exclude=node_modules --exclude=.ci-once . | (cd ${WORK} && tar xf -)`,
  );
  fs.symlinkSync(path.join(SRC, "node_modules"), path.join(WORK, "node_modules"));
  const store = new LocalFolderStore(path.join(OUT, "store"));
  fs.rmSync(path.join(OUT, "store"), { recursive: true, force: true });
  const env = {
    os: process.platform,
    arch: process.arch,
    node: process.versions.node.split(".").slice(0, 2).join("."),
    jest: "30",
    runnerImage: null,
    matrix: {},
  };
  const deps = {
    core,
    store,
    exec: spawnExec,
    env,
    processEnv: { ...process.env },
    now: () => new Date(),
    log: (m: string) => console.log(m),
  };
  const base: RunOptions = {
    root: WORK,
    mode: "enforce",
    testCommand: "npm test",
    jestBin: "npx jest --maxWorkers=4",
    trusted: false,
    forceFull: false,
    extraGlobalPatterns: [],
    repoName: "local/orange",
    commit: "c0",
    sampleRate: 0,
    outDir: path.join(WORK, ".ci-once"),
  };
  const log: string[] = [];
  const step = async (name: string, o: Partial<RunOptions>, edit?: string) => {
    let orig: string | null = null;
    if (edit) {
      orig = fs.readFileSync(path.join(WORK, edit), "utf8");
      fs.writeFileSync(path.join(WORK, edit), `${orig}\n// scenario edit\n`);
    }
    const { report, receipt } = await runOnce({ ...base, ...o }, deps);
    const proof = JSON.parse(fs.readFileSync(path.join(WORK, ".ci-once", "proof.json"), "utf8"));
    if (edit && orig !== null) fs.writeFileSync(path.join(WORK, edit), orig);
    log.push(
      `### ${name}\n\n\`\`\`\n${receipt}\`\`\`\nran: ${proof.run.map((r: { path: string }) => r.path).join(", ") || "(none)"}\nreport: ${JSON.stringify(report)}\n`,
    );
    fs.writeFileSync(path.join(OUT, "receipts.md"), log.join("\n"));
  };
  fs.mkdirSync(OUT, { recursive: true });
  await step("baseline (trusted push, full + record)", { trusted: true, mode: "shadow" });
  await step("shadow PR, no change", { mode: "shadow" });
  await step("(a) feature2-only change: src/feature2/coupons.ts", {}, "src/feature2/coupons.ts");
  await step("(b) shared change: src/shared/validate.ts", {}, "src/shared/validate.ts");
  await step("(c) README change", {}, "README.md");
  await step("(d) lockfile change", {}, "package-lock.json");
});

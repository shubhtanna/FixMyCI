import { describe, expect, it } from "vitest";
import {
  hasCiOnce,
  newWorkflow,
  packageManager,
  planRepo,
  rewriteWorkflow,
  usesJest,
} from "./lib.mjs";

const A = "o/FixMyCI@v1";
const wf = (steps, extra = "") => `name: ci
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
${extra}    steps:
      - uses: actions/checkout@v4 # keep me
      - run: npm ci
${steps}
  lint:
    runs-on: ubuntu-latest
    steps:
      - run: npm run lint
`;

describe("rewriteWorkflow", () => {
  it("replaces a one-line npm test step and keeps everything else byte-for-byte", () => {
    const r = rewriteWorkflow(wf("      - run: npm test"), { action: A });
    expect(r.text).toBe(wf(`      - name: Test (CI ONCE)\n        uses: ${A}`));
    expect(r.steps).toEqual([{ command: "npm test", workingDirectory: "." }]);
  });

  it("keeps name, env and if; moves working-directory into with; drops shell", () => {
    const step = `      - name: Unit tests
        if: always()
        run: yarn test --ci
        shell: bash
        working-directory: packages/app
        env:
          TZ: UTC`;
    const r = rewriteWorkflow(wf(step), { action: A, mode: "enforce" });
    expect(r.text).toContain(`      - name: Unit tests
        if: always()
        env:
          TZ: UTC
        uses: ${A}
        with:
          working-directory: packages/app
          test-command: "yarn test --ci"
          mode: enforce
`);
    expect(r.text).not.toContain("shell:");
    expect(r.steps[0]?.workingDirectory).toBe("packages/app");
  });

  it("handles a block scalar with a single command", () => {
    const r = rewriteWorkflow(wf("      - name: t\n        run: |\n          npx jest --ci"), {
      action: A,
    });
    expect(r.text).toContain(`uses: ${A}\n        with:\n          test-command: "npx jest --ci"`);
    expect(r.text).not.toContain("run: |");
  });

  it("leaves multi-command run blocks alone and says so", () => {
    const step = "      - run: |\n          npm run build\n          npm test";
    const r = rewriteWorkflow(wf(step), { action: A });
    expect(r.steps).toEqual([]);
    expect(r.text).toBe(wf(step));
    expect(r.skipped[0]).toMatch(/multi-line/);
  });

  it("ignores non-test commands", () => {
    const r = rewriteWorkflow(wf("      - run: npm run test:e2e && echo"), { action: A });
    expect(r.steps).toEqual([]);
  });

  it("passes the matrix in matrix jobs", () => {
    const extra = "    strategy:\n      matrix:\n        node: [20, 22]\n";
    const r = rewriteWorkflow(wf("      - run: pnpm test", extra), { action: A });
    expect(r.text).toContain("with:\n          matrix: ${{ toJSON(matrix) }}");
  });
});

describe("planRepo", () => {
  const repo = (
    workflows,
    files = { "./package.json": '{"devDependencies":{"jest":"30"}}' },
    dir = [],
  ) => ({
    workflows,
    read: (p) => files[p] ?? null,
    files: () => dir,
  });

  it("changes a Jest workflow", () => {
    const p = planRepo(repo({ "w.yml": wf("      - run: npm test") }), { action: A });
    expect(p.status).toBe("changed");
    expect(Object.keys(p.writes)).toEqual(["w.yml"]);
  });

  it("is idempotent", () => {
    const p = planRepo(repo({ "w.yml": wf(`      - uses: ${A}`) }), { action: A });
    expect(p.status).toBe("already");
  });

  it("skips repos without Jest", () => {
    const p = planRepo(
      repo(
        { "w.yml": wf("      - run: npm test") },
        { "./package.json": '{"devDependencies":{"vitest":"5"}}' },
      ),
    );
    expect(p.status).toBe("no-jest");
    expect(p.writes).toEqual({});
  });

  it("creates a workflow when there is none, with the right package manager and branch", () => {
    const p = planRepo(repo({}, undefined, ["pnpm-lock.yaml"]), { action: A, branch: "trunk" });
    expect(p.status).toBe("created");
    const t = p.writes[".github/workflows/ci-once.yml"];
    expect(t).toContain("branches: [trunk]");
    expect(t).toContain("pnpm/action-setup");
    expect(t).toContain(`uses: ${A}`);
  });

  it("does not add a second workflow next to existing ones unless asked", () => {
    const flows = { "w.yml": wf("      - run: npm run lint") };
    expect(planRepo(repo(flows), { action: A }).status).toBe("no-test-step");
    expect(planRepo(repo(flows), { action: A, create: true }).status).toBe("created");
  });
});

describe("helpers", () => {
  it("detects Jest", () => {
    expect(usesJest('{"scripts":{"test":"jest --ci"}}')).toBe(true);
    expect(usesJest('{"scripts":{"test":"vitest"}}')).toBe(false);
    expect(usesJest("not json")).toBe(false);
  });
  it("detects an existing install", () => {
    expect(hasCiOnce("      - uses: shubhtanna/FixMyCI@v1")).toBe(true);
    expect(hasCiOnce("      - uses: actions/checkout@v4")).toBe(false);
  });
  it("picks the package manager and builds a valid-looking workflow", () => {
    expect(packageManager(["yarn.lock"])).toBe("yarn");
    expect(newWorkflow({ action: A })).toContain("npm ci");
  });
});

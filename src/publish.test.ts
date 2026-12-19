import { describe, expect, it } from "vitest";
import type { RunReport } from "../packages/core/src/contract.js";
import { runFull, shellArgs } from "./failsafe.js";
import { basicReceipt, COMMENT_MARKER, outputsFor, upsertComment } from "./publish.js";

describe("fail-safe", () => {
  it("reports fell-back and passes or fails with the command", async () => {
    const ok = await runFull(async () => 0, "npm test", "/r", "shadow", "internal error: x");
    expect(ok).toMatchObject({ fellBack: true, passed: true, reason: "internal error: x" });
    const bad = await runFull(async () => 1, "npm test", "/r", "enforce", "why");
    expect(bad.passed).toBe(false);
  });
  it("uses a shell", () => {
    expect(shellArgs("npm test", "linux")).toEqual(["bash", ["-c", "npm test"]]);
    expect(shellArgs("npm test", "win32")[0]).toBe("cmd.exe");
  });
});

describe("publish helpers", () => {
  it("maps every output", async () => {
    const r: RunReport = await runFull(async () => 0, "t", "/", "shadow", "why");
    const o = outputsFor(r);
    expect(Object.keys(o).sort()).toEqual([
      "escapes",
      "estimated-minutes-saved",
      "fell-back",
      "mode",
      "reason",
      "test-files-reused",
      "test-files-run",
      "tests-reused",
      "tests-run",
    ]);
    expect(o["fell-back"]).toBe("true");
    expect(basicReceipt(r, "https://x/proof")).toContain("https://x/proof");
  });
  it("updates the marked comment instead of adding another", async () => {
    const calls: string[] = [];
    const api = {
      list: async () => [
        { id: 1, body: "hi" },
        { id: 2, body: `${COMMENT_MARKER}\nold` },
      ],
      create: async () => {
        calls.push("create");
      },
      update: async (id: number) => {
        calls.push(`update ${id}`);
      },
    };
    expect(await upsertComment(api, "new")).toBe("updated");
    expect(calls).toEqual(["update 2"]);
    expect(await upsertComment({ ...api, list: async () => [] }, "new")).toBe("created");
  });
});

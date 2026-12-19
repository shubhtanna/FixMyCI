import { defineConfig } from "vitest/config";

// Not part of `npm test`: the Orange scenarios spawn real Jest and take minutes.
export default defineConfig({
  test: {
    root: new URL("../../..", import.meta.url).pathname,
    include: ["packages/runner/test/orange.scenario.ts"],
    testTimeout: 1_800_000,
  },
});

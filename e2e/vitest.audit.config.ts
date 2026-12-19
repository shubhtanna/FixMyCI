import { defineConfig } from "vitest/config";

// The mutation audit spawns about 95 full Jest runs, so it lives outside `npm run check`.
export default defineConfig({
  test: {
    include: ["e2e/mutation-audit.audit.ts"],
    testTimeout: 60 * 60_000,
    hookTimeout: 60 * 60_000,
  },
});

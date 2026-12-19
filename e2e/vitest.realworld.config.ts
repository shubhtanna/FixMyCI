import { defineConfig } from "vitest/config";

// The Phase 9 real-world replay runs about 31 full Jest runs of an external clone, so it
// lives outside `npm run check`.
export default defineConfig({
  test: {
    include: ["e2e/realworld-replay.audit.ts"],
    testTimeout: 120 * 60_000,
    hookTimeout: 120 * 60_000,
  },
});

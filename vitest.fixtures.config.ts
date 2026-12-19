import { defineConfig } from "vitest/config";

// Fixture suites spawn real Jest runs, so they live outside `npm run check`'s unit tests.
export default defineConfig({
  test: {
    include: [
      "packages/*/test/**/*.fixtures.test.{ts,mts}",
      "packages/jest-recorder/test/fixtures.test.mts",
    ],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});

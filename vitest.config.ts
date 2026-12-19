import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.{ts,mts}", "src/**/*.test.ts", "gh-ci-once/*.test.mjs"],
    // Fixtures and the demo app carry their own Jest suites; vitest must not pick them up.
    // The fixture harness spawns Jest and runs with `npm run test:fixtures`.
    exclude: [
      "**/node_modules/**",
      "fixtures/**",
      "demo/**",
      "dist/**",
      "**/*.fixtures.test.*",
      "**/fixtures.test.mts",
      "**/*.measure.test.*",
    ],
  },
});

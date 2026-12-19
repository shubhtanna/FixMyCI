import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "src/**/*.test.ts"],
    // Fixtures and the demo app carry their own Jest suites; vitest must not pick them up.
    exclude: ["**/node_modules/**", "fixtures/**", "demo/**", "dist/**"],
  },
});

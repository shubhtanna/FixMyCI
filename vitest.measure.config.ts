import { defineConfig } from "vitest/config";

// Long-running measurements (minutes). Never part of `npm run check`.
export default defineConfig({
  test: { include: ["packages/*/test/**/*.measure.test.{ts,mts}"], testTimeout: 900_000 },
});

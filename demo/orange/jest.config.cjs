/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/src"],
  testMatch: ["**/*.test.ts"],
  // The suites seed a shared in-memory store, as database-backed suites do, so they run
  // one file at a time. This also keeps timings comparable across machines.
  maxWorkers: 1,
};

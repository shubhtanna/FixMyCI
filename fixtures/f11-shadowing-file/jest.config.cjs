module.exports = {
  testEnvironment: "node",
  testMatch: ["**/*.test.js"],
  // "./config" resolves to config.js before config.ts, so adding config.js shadows config.ts.
  moduleFileExtensions: ["js", "ts"],
  transform: {},
};

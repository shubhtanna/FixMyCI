const { execFileSync } = require("node:child_process");

test("spawns node", () =>
  expect(execFileSync(process.execPath, ["-e", "process.stdout.write('ok')"]).toString()).toBe(
    "ok",
  ));

const fs = require("node:fs");
const path = require("node:path");

test("reads fixture.json", () => {
  const raw = fs.readFileSync(path.join(__dirname, "..", "data", "fixture.json"), "utf8");
  expect(JSON.parse(raw).value).toBe(7);
});

const fs = require("node:fs");
const path = require("node:path");

test("reads a.json", () => {
  const a = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "a.json"), "utf8"));
  expect(a.value).toBe(1);
});

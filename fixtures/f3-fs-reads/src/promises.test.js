const fs = require("node:fs/promises");
const path = require("node:path");

test("reads b.json", async () => {
  const b = JSON.parse(await fs.readFile(path.join(__dirname, "..", "data", "b.json"), "utf8"));
  expect(b.value).toBe(2);
});

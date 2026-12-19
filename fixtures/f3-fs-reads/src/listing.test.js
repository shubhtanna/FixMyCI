const fs = require("node:fs");
const path = require("node:path");

test("lists templates", () => {
  expect(fs.readdirSync(path.join(__dirname, "..", "templates")).sort()).toEqual([
    "bye.txt",
    "hello.txt",
  ]);
});

const app = require("../src/app");
test("app reads config", () => expect(app()).toBe("from-ts"));

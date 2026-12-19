const greet = require("./greet");

test("greets", () => expect(greet("Orange")).toMatchSnapshot());

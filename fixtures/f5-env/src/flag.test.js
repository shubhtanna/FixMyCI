const { featureOn } = require("./flags");

test("flag is a boolean", () => expect(typeof featureOn()).toBe("boolean"));

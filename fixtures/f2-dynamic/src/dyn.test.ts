import { load } from "./loader";

test("loads alpha on demand", async () => expect(await load("alpha")).toBe("alpha"));

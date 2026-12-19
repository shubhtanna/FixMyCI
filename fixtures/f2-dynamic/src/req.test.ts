import { pick } from "./pick";

test("requires one by name", () => expect(pick("one").name).toBe("one"));

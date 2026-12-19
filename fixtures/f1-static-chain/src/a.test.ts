import { quad, sizeOf } from "./a";

test("quad", () => expect(quad(3)).toBe(12));
test("registered", () => expect((globalThis as { registered?: boolean }).registered).toBe(true));
test("sizeOf", () => expect(sizeOf({ size: 4 })).toBe(4));

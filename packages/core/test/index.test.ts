import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION } from "../src/index.js";

describe("core skeleton", () => {
  it("exposes the baseline schema version", () => {
    expect(SCHEMA_VERSION).toBe(1);
  });
});

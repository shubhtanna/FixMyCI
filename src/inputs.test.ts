import { describe, expect, it } from "vitest";
import { nodeMajorMinor, runnerImage } from "./envinfo.js";
import { parseMatrix, readInputs, splitList } from "./inputs.js";

describe("inputs", () => {
  it("needs no inputs", () => {
    const i = readInputs(() => "");
    expect(i).toMatchObject({
      mode: "shadow",
      workingDirectory: ".",
      comment: false,
      matrix: {},
      matrixError: null,
      extraGlobalInputs: [],
    });
  });
  it("splits globs on newlines and commas", () => {
    expect(splitList("a/**\n b.json, c\n\n")).toEqual(["a/**", "b.json", "c"]);
  });
  it("parses the matrix", () => {
    expect(parseMatrix('{"node":20}')).toEqual({ matrix: { node: 20 }, error: null });
    expect(parseMatrix("null").error).toBeNull();
    expect(parseMatrix("[1]").error).toMatch(/object/);
    expect(parseMatrix("{nope").error).toMatch(/JSON/);
  });
});

describe("envinfo", () => {
  it("formats node and runner image", () => {
    expect(nodeMajorMinor("v24.3.1")).toBe("24.3");
    expect(runnerImage({ ImageOS: "ubuntu24", ImageVersion: "20261201.1" })).toBe(
      "ubuntu24/20261201.1",
    );
    expect(runnerImage({})).toBeNull();
  });
});

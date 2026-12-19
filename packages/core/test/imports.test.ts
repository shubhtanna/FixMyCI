import * as path from "node:path";
import { describe, expect, it } from "vitest";
import {
  type FileSystem,
  importSpecifiers,
  resolveRelative,
  staticClosure,
} from "../src/imports.js";

function memFs(files: Record<string, string>): FileSystem {
  return {
    isFile: (p) => Object.hasOwn(files, p),
    read: (p) => {
      const s = files[p];
      if (s === undefined) throw new Error(`ENOENT ${p}`);
      return s;
    },
  };
}

describe("importSpecifiers", () => {
  it("finds every import form", () => {
    const src = [
      'import a from "./a";',
      'import type { T } from "./types";',
      'import "./side-effect";',
      'export * from "./reexport";',
      'export { x } from "./named";',
      'const r = require("./req");',
      'const d = await import("./dyn");',
      'jest.mock("./mocked");',
      "import {\n  multi,\n  line,\n} from './multi';",
    ].join("\n");
    expect(importSpecifiers(src).sort()).toEqual(
      [
        "./a",
        "./dyn",
        "./mocked",
        "./multi",
        "./named",
        "./req",
        "./reexport",
        "./side-effect",
        "./types",
      ].sort(),
    );
  });
  it("ignores computed specifiers", () =>
    expect(importSpecifiers("require(dir + name)")).toEqual([]));
});

describe("resolveRelative", () => {
  const fsys = memFs({
    "/r/src/a.ts": "",
    "/r/src/lib/index.ts": "",
    "/r/src/b.js": "",
    "/r/src/b.ts": "",
  });
  it("adds extensions", () =>
    expect(resolveRelative("/r/src/x.ts", "./a", fsys)).toEqual(["/r/src/a.ts"]));
  it("finds index files", () =>
    expect(resolveRelative("/r/src/x.ts", "./lib", fsys)).toEqual(["/r/src/lib/index.ts"]));
  it("maps .js to .ts", () =>
    expect(resolveRelative("/r/src/x.ts", "./a.js", fsys)).toEqual(["/r/src/a.ts"]));
  it("returns every shadowing candidate", () =>
    expect(resolveRelative("/r/src/x.ts", "./b", fsys).sort()).toEqual([
      "/r/src/b.js",
      "/r/src/b.ts",
    ]));
  it("skips bare specifiers", () =>
    expect(resolveRelative("/r/src/x.ts", "lodash", fsys)).toEqual([]));
});

describe("staticClosure", () => {
  it("follows type-only imports transitively and stays inside the root", () => {
    const fsys = memFs({
      "/r/src/a.ts": 'import type { S } from "./types";\nimport x from "lodash";',
      "/r/src/types.ts": 'import type { U } from "./more";',
      "/r/src/more.ts": 'import "../../outside";',
      "/outside.ts": "",
    });
    const out = [...staticClosure(["/r/src/a.ts"], "/r", fsys)]
      .map((p) => path.relative("/r", p))
      .sort();
    expect(out).toEqual(["src/a.ts", "src/more.ts", "src/types.ts"]);
  });
});

import { describe, expect, it } from "vitest";
import { parseBaseline, select } from "../src/index.js";
import { base, FILES, sel } from "./helpers.js";

const good = () => JSON.parse(JSON.stringify(base().baseline));

describe("parseBaseline (F10)", () => {
  it("accepts a built baseline and its JSON string", () => {
    expect(parseBaseline(good()).schemaVersion).toBe(1);
    expect(parseBaseline(JSON.stringify(good())).schemaVersion).toBe(1);
  });
  it("F10: unknown schemaVersion throws", () => {
    expect(() => parseBaseline({ ...good(), schemaVersion: 2 })).toThrow(/schemaVersion/);
    expect(() => parseBaseline({ ...good(), schemaVersion: "1" })).toThrow(/schemaVersion/);
  });
  it("F10: corrupt JSON throws", () => {
    expect(() => parseBaseline('{"schemaVersion":1,')).toThrow();
    expect(() => parseBaseline(null)).toThrow();
    expect(() => parseBaseline([])).toThrow();
  });
  // biome-ignore lint/suspicious/noExplicitAny: mutating untyped baseline JSON
  const mutations: [string, (b: Record<string, any>) => void][] = [
    [
      "unknown top-level field",
      (b) => {
        b.extra = 1;
      },
    ],
    [
      "missing salt",
      (b) => {
        delete b.salt;
      },
    ],
    [
      "bad envKey",
      (b) => {
        b.envKey = "xyz";
      },
    ],
    [
      "bad createdAt",
      (b) => {
        b.createdAt = "yesterday";
      },
    ],
    [
      "bad global hash",
      (b) => {
        b.globalInputs["package.json"] = "nothex";
      },
    ],
    [
      "bad status",
      (b) => {
        b.testFiles["src/a/a.test.js"].status = "ok";
      },
    ],
    [
      "negative reuseCount",
      (b) => {
        b.testFiles["src/a/a.test.js"].reuseCount = -1;
      },
    ],
    [
      "fractional cleanStreak",
      (b) => {
        b.testFiles["src/a/a.test.js"].cleanStreak = 1.5;
      },
    ],
    [
      "unknown file field",
      (b) => {
        b.testFiles["src/a/a.test.js"].x = true;
      },
    ],
    [
      "tainted wrong type",
      (b) => {
        b.testFiles["src/a/a.test.js"].tainted = false;
      },
    ],
    [
      "missing shadow",
      (b) => {
        delete b.shadow;
      },
    ],
    [
      "bad listedDir hash",
      (b) => {
        b.testFiles["src/a/a.test.js"].listedDirs = { src: 1 };
      },
    ],
    [
      "env not object",
      (b) => {
        b.env = "linux";
      },
    ],
  ];
  for (const [name, mutate] of mutations) {
    it(`rejects: ${name}`, () => {
      const b = good();
      mutate(b);
      expect(() => parseBaseline(b)).toThrow();
    });
  }
  it("F10: a caller that catches the throw falls back to a full run", () => {
    let baseline = null;
    try {
      baseline = parseBaseline("{corrupt");
    } catch {
      baseline = null;
    }
    expect(select(sel(baseline, FILES)).fullRunReason).toBe("no baseline");
  });
});

import { describe, expect, it } from "vitest";
import {
  classifyRead,
  classifyStack,
  isLoopback,
  isSecretLikeEnvKey,
  stackFiles,
} from "../src/classify.js";

const roots = { projectRoot: "/repo", ignoredRoots: ["/opt/node", "/repo-cache"] };

describe("classifyRead", () => {
  it("project files are inputs", () => expect(classifyRead("/repo/src/a.ts", roots)).toBe("input"));
  it("node_modules anywhere is a dependency", () => {
    expect(classifyRead("/repo/node_modules/x/i.js", roots)).toBe("dependency");
    expect(classifyRead("/home/u/.global/node_modules/x/i.js", roots)).toBe("dependency");
  });
  it("ignored roots are ignored", () =>
    expect(classifyRead("/opt/node/lib/x.js", roots)).toBe("ignored"));
  it("CI ONCE's own folder is ignored", () =>
    expect(classifyRead("/repo/.ci-once/records/a.json", roots)).toBe("ignored"));
  it("git internals are ignored", () =>
    expect(classifyRead("/repo/.git/HEAD", roots)).toBe("ignored"));
  it("anything else is outside the root", () => {
    expect(classifyRead("/etc/hosts", roots)).toBe("outside-root");
    expect(classifyRead("/repo2/a.ts", roots)).toBe("outside-root");
  });
});

describe("isSecretLikeEnvKey", () => {
  it.each([
    "API_TOKEN",
    "GITHUB_TOKEN",
    "DB_PASSWORD",
    "AWS_SECRET_ACCESS_KEY",
    "STRIPE_KEY",
    "AUTH_HEADER",
    "PRIVATE_PEM",
  ])("%s is secret-like", (k) => expect(isSecretLikeEnvKey(k)).toBe(true));
  it.each(["TZ", "NODE_ENV", "FEATURE_FLAG", "CART_MAX_ITEMS", "LANG"])("%s is not", (k) =>
    expect(isSecretLikeEnvKey(k)).toBe(false),
  );
});

describe("isLoopback", () => {
  it.each(["localhost", "127.0.0.1", "127.1.2.3", "::1", "[::1]", undefined, ""])(
    "%s is loopback",
    (h) => expect(isLoopback(h)).toBe(true),
  );
  it.each(["example.com", "10.0.0.1", "192.168.1.1"])("%s is not", (h) =>
    expect(isLoopback(h)).toBe(false),
  );
});

describe("stack attribution", () => {
  const frame = (f: string) => `    at fn (${f}:10:5)`;
  const stack = (...files: string[]) => ["Error", ...files.map(frame)].join("\n");

  it("parses frame files", () =>
    expect(
      stackFiles(stack("/repo/src/a.ts", "/repo/node_modules/jest-runtime/build/index.js")),
    ).toEqual(["/repo/src/a.ts", "/repo/node_modules/jest-runtime/build/index.js"]));
  it("parses frames without a function name", () =>
    expect(stackFiles("Error\n    at /repo/src/a.ts:1:2")).toEqual(["/repo/src/a.ts"]));
  it("project code on the stack makes it the user's", () =>
    expect(
      classifyStack(stack("/repo/node_modules/debug/index.js", "/repo/src/a.ts"), "/repo"),
    ).toBe("user"));
  it("a transformer with no project code is a transform read", () =>
    expect(
      classifyStack(
        stack(
          "/repo/node_modules/typescript/lib/typescript.js",
          "/repo/node_modules/ts-jest/dist/x.js",
        ),
        "/repo",
      ),
    ).toBe("transform"));
  it("scoped transformer packages count", () =>
    expect(classifyStack(stack("/repo/node_modules/@babel/core/lib/x.js"), "/repo")).toBe(
      "transform",
    ));
  it("Jest's runtime alone is machinery", () =>
    expect(classifyStack(stack("/repo/node_modules/jest-runtime/build/index.js"), "/repo")).toBe(
      "machinery",
    ));
  it("CI ONCE's own files are not project code", () =>
    expect(classifyStack(stack("/repo/.ci-once/x.js"), "/repo")).toBe("machinery"));
});

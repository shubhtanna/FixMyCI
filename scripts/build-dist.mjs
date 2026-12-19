// Builds the Action bundle: dist/index.js (ncc) plus the Jest recorder in dist/recorder.
// The recorder is loaded by Jest in the user's project (node --require / testEnvironment), so
// it ships as plain CommonJS files next to the bundle, not inside it.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: "inherit" });

const tmp = path.join(root, ".dist-build");
rmSync(path.join(root, "dist"), { recursive: true, force: true });
rmSync(tmp, { recursive: true, force: true });
// ncc 0.45's TypeScript loader calls the TypeScript JS API, which TypeScript 7 no longer has
// ("Cannot read properties of undefined (reading 'fileExists')"). So tsc compiles first and
// ncc bundles the emitted ESM JavaScript.
run("npx", ["tsc", "-p", "scripts/tsconfig.dist.json"]);
// tsc picks CJS or ESM per source package.json ("type"); ncc must see the same, so copy them.
for (const pkg of readdirSync(path.join(root, "packages"))) {
  const src = path.join(root, "packages", pkg, "package.json");
  const dst = path.join(tmp, "packages", pkg);
  if (existsSync(src) && existsSync(dst)) copyFileSync(src, path.join(dst, "package.json"));
}
run("npx", [
  "ncc",
  "build",
  ".dist-build/src/main.js",
  "-o",
  "dist",
  "--source-map",
  "--license",
  "licenses.txt",
]);
rmSync(tmp, { recursive: true, force: true });
run("npm", ["run", "build:recorder"]);

const from = path.join(root, "packages/jest-recorder/build");
const to = path.join(root, "dist/recorder");
mkdirSync(to, { recursive: true });
for (const f of readdirSync(from)
  .filter((f) => f.endsWith(".js"))
  .sort()) {
  copyFileSync(path.join(from, f), path.join(to, f));
}
// The repo's package.json says "type": "module"; the recorder is CommonJS.
writeFileSync(path.join(to, "package.json"), `${JSON.stringify({ type: "commonjs" }, null, 2)}\n`);

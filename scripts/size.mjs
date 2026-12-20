import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const pkg = "@rajaniraiyn/react-solid-signals";
const solid = "@solidjs/signals";
const targets = {
  "Solid signal": [solid, "createSignal"],
  "Solid primitives": [solid, "createSignal, createEffect, createRoot, untrack"],
  "value": [pkg, "useSignalValue"],
  "signal": [pkg, "useSignal"],
  "counter": [pkg, "useSignal"],
  "selector": [pkg, "useSignalSelector"],
  "resource state": [pkg, "useResourceState"],
  "suspense": [pkg, "useResource"],
  "factory": [pkg + "/resource", "createResource"],
  "full": [pkg, "*"],
};

console.log("Browser ESM with React external. Sizes in bytes.");
for (const [name, [source, symbols]] of Object.entries(targets)) {
  const exports = symbols === "*" ? "*" : "{ " + symbols + " }";
  let contents = `export ${exports} from "${source}";`;
  if (name === "counter") contents += `export { createSignal } from "${solid}";`;
  const result = await build({
    stdin: { contents, resolveDir: process.cwd() },
    bundle: true, minify: true, write: false, metafile: true, format: "esm",
    platform: "browser", external: ["react"], define: { "process.env.NODE_ENV": '"production"' },
  });
  const [output] = Object.values(result.metafile.outputs);
  const inputs = Object.keys(output.inputs).filter(path => output.inputs[path].bytesInOutput > 0);
  const kept = pattern => inputs.some(path => path.includes(pattern));
  assert.equal(kept("/use-sync-external-store/"), ["selector", "full"].includes(name), name);
  if (name === "resource state" || name === "suspense") {
    assert.ok(!kept("@solidjs/signals/"), name);
  }
  if (name === "factory") assert.equal(output.imports.length, 0);
  if (["signal", "counter", "value"].includes(name)) {
    assert.ok(!kept("dist/resource.js") && !kept("/store/"), name);
  }
  const file = result.outputFiles[0].contents;
  console.log(name.padEnd(18), file.length, "minified,", gzipSync(file, { level: 9 }).length, "gzip");
  if (process.env.DETAILS) console.log(inputs);
}

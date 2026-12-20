import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { test } from "bun:test";
import { pathToFileURL } from "node:url";
import { Window } from "happy-dom";
import { act, createElement } from "react";

test("a tree-shaken counter contains one working Solid runtime", async () => {
  const temp = await mkdtemp("node_modules/.counter-");
  globalThis.window = new Window();
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createRoot } = await import("react-dom/client");
  const element = document.createElement("div");
  const root = createRoot(element);
  try {
    const { outputs } = await Bun.build({
      entrypoints: ["counter.js"],
      files: {
        "counter.js": `
          export { createSignal, flush } from "@solidjs/signals";
          export { useSignal } from "@rajaniraiyn/react-solid-signals";
        `,
      },
      minify: true, format: "esm", external: ["react"],
    });
    const file = temp + "/counter.mjs";
    await Bun.write(file, outputs[0]);
    const { createSignal, useSignal, flush } = await import(pathToFileURL(file));
    const count = createSignal(0);
    function Counter() { return useSignal(count[0]); }
    await act(() => root.render(createElement(Counter)));
    assert.equal(element.textContent, "0");
    await act(() => { count[1](1); flush(); });
    assert.equal(element.textContent, "1");
  } finally {
    await act(() => root.unmount());
    await window.happyDOM.close();
    await rm(temp, { recursive: true });
  }
});

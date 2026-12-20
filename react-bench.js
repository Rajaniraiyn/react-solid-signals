// Run NODE_ENV=production node react-bench.js after compiling.
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { createElement, useState } from "react";
import { createSignal, flush } from "@solidjs/signals";
import { useSignal } from "react-async-signals";

globalThis.window = new Window();
globalThis.document = window.document;
const { createRoot } = await import("react-dom/client");
const { flushSync } = await import("react-dom");

function mount(useSolid) {
  const container = document.createElement("div");
  const root = createRoot(container);
  const signal = createSignal(0);
  const useValue = useSolid ? () => useSignal(signal) : () => useState(0);
  let write;
  function Counter() {
    const [value, set] = useValue();
    write = set;
    return createElement("span", null, value);
  }
  flushSync(() => root.render(createElement(Counter)));
  flush();
  return {
    run(size) {
      let n = 0;
      const start = performance.now();
      for (let i = 0; i < 2000; i++) {
        flushSync(() => {
          for (let j = 0; j < size; j++) write(++n);
          if (useSolid) flush();
        });
      }
      const elapsed = performance.now() - start;
      assert.equal(container.textContent, String(n));
      return 2000000 / elapsed;
    },
    dispose: () => root.unmount(),
  };
}

for (const size of [1, 100]) {
  const samples = [[], []];
  for (let round = 0; round < 13; round++) {
    for (const i of [round % 2, 1 - round % 2]) {
      const instance = mount(i === 1);
      const rate = instance.run(size);
      instance.dispose();
      if (round >= 4) samples[i].push(rate);
    }
  }
  console.log(size, "writes/commit, median commits/s",
    Object.fromEntries(samples.map((runs, i) => [
      i ? "useSignal" : "useState", Math.round(runs.sort((a, b) => a - b)[4]),
    ])));
}
await window.happyDOM.close();

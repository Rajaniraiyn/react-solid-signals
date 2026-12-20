// Run NODE_ENV=production node react-bench.js after compiling.
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { createElement, memo, useState } from "react";
import { createSignal, flush } from "@solidjs/signals";
import { useSignal } from "@rajaniraiyn/react-solid-signals";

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

// Same displayed list and sequence of updates. Compare a memoized parent-owned
// list, independent row state, and independent Solid signals.
const width = 100;
const steps = 500;
function listCase(strategy) {
  const container = document.createElement("div");
  const root = createRoot(container);
  const initial = Array(width).fill(0);
  const setters = [];
  let setList;
  let renders = 0;
  function cell(value) {
    renders++;
    return createElement("span", null, value);
  }
  const Row = memo(({ value }) => cell(value));
  function Parent() {
    const [values, update] = useState(initial);
    setList = update;
    return values.map((value, key) => createElement(Row, { key, value }));
  }
  function Local({ index }) {
    const [value, set] = useState(0);
    setters[index] = set;
    return cell(value);
  }
  function SignalCell({ read }) {
    return cell(useSignal(read));
  }
  const children = strategy === "parent" ? createElement(Parent) : initial.map((_, key) => {
    if (strategy === "local") return createElement(Local, { key, index: key });
    const [read, set] = createSignal(0);
    setters[key] = set;
    return createElement(SignalCell, { key, read });
  });
  flushSync(() => root.render(children));
  flush();
  const start = performance.now();
  for (let i = 0; i < steps; i++) {
    const index = i % width;
    flushSync(() => {
      if (strategy === "parent") setList(prev => prev.with(index, i + 1));
      else setters[index](i + 1);
      if (strategy === "signals") flush();
    });
  }
  const elapsed = performance.now() - start;
  assert.equal(renders, width + steps);
  assert.deepEqual([...container.children].map(el => Number(el.textContent)),
    initial.map((_, i) => steps - width + i + 1));
  root.unmount();
  return steps * 1000 / elapsed;
}

const strategies = ["parent", "local", "signals"];
const rates = new Map(strategies.map(key => [key, []]));
for (let round = 0; round < 12; round++) {
  for (let offset = 0; offset < strategies.length; offset++) {
    const key = strategies[(round + offset) % strategies.length];
    const rate = listCase(key);
    if (round >= 3) rates.get(key).push(rate);
  }
}
console.log("100 rows, median commits/s", Object.fromEntries(
  [...rates].map(([key, runs]) => [key, Math.round(runs.sort((a, b) => a - b)[4])]),
));
await window.happyDOM.close();

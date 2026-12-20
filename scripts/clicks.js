// One click per task. Measure dispatch through React commit, without forcing
// either runtime to flush. This measures simulated event latency, not paint.

import { createElement, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createSignal } from "@solidjs/signals";
import { useSignal } from "@rajaniraiyn/react-solid-signals";

const channel = new MessageChannel();
function nextClick(resolve) {
  channel.port1.onmessage = resolve;
  channel.port2.postMessage(null);
}

async function sample(solid) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const signal = createSignal(0);
  const useCounter = solid ? () => useSignal(signal) : () => useState(0);
  const timings = [];
  let start, advance;
  function Button() {
    const [n, set] = useCounter();
    useLayoutEffect(() => {
      if (n > 0) {
        timings.push((performance.now() - start) * 1000);
        advance();
      }
    }, [n]);
    return createElement("button", { onClick: () => set(x => x + 1) }, n);
  }

  try {
    flushSync(() => root.render(createElement(Button)));
    for (let i = 0; i < 1000; i++) {
      await new Promise(nextClick);
      await new Promise(resolve => {
        advance = resolve;
        start = performance.now();
        el.firstChild.click();
      });
    }
    if (el.textContent !== "1000" || timings.length !== 1000) throw Error("Skipped commits");
    return timings;
  } finally {
    root.unmount();
    el.remove();
  }
}

const results = [[], []];
for (let round = 0; round < 12; round++) {
  for (const index of [round % 2, 1 - round % 2]) {
    const times = await sample(index === 1);
    if (round >= 4) results[index].push(...times);
  }
}
for (const [index, times] of results.entries()) {
  times.sort((a, b) => a - b);
  const percentile = p => times[Math.floor(times.length * p)].toFixed(2);
  const mean = times.reduce((a, b) => a + b) / times.length;
  console.log(index ? "useSignal" : "useState", "click to commit (µs)",
    "mean", mean.toFixed(2), "median", percentile(0.5), "p95", percentile(0.95));
}
channel.port1.close();
channel.port2.close();

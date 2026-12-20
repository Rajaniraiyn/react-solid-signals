import assert from "node:assert/strict";
import * as solid from "@solidjs/signals";
import * as alien from "alien-signals";
import * as preact from "@preact/signals-core";

const count = 50000;
const size = Number(process.argv[2] || 1);
assert.ok(size > 0 && count % size === 0);
const cases = {
  Alien(consume) {
    const input = alien.signal(0);
    const double = alien.computed(() => input() * 2);
    return [input, alien.effect(() => consume(double())), fn => {
      alien.startBatch();
      try { fn(); } finally { alien.endBatch(); }
    }];
  },
  Preact(consume) {
    const input = preact.signal(0);
    const double = preact.computed(() => input.value * 2);
    return [n => { input.value = n; }, preact.effect(() => consume(double.value)), preact.batch];
  },
  Solid(consume) {
    return solid.createRoot(stop => {
      const [input, write] = solid.createSignal(0);
      const double = solid.createMemo(() => input() * 2);
      solid.createEffect(double, consume);
      solid.flush();
      return [size === 1 ? n => { write(n); solid.flush(); } : write, stop, fn => { fn(); solid.flush(); }];
    });
  },
};
const names = Object.keys(cases);
const samples = names.map(() => []);
for (let round = 0; round < 15; round++) {
  for (let offset = 0; offset < names.length; offset++) {
    const i = (round + offset) % names.length;
    let total = 0;
    let runs = 0;
    const [write, stop, batch] = cases[names[i]](value => { total += value; runs++; });
    const start = performance.now();
    if (size === 1) {
      for (let j = 1; j <= count; j++) write(j);
    } else {
      for (let base = 0; base < count; base += size) {
        batch(() => {
          for (let j = 1; j <= size; j++) write(base + j);
        });
      }
    }
    const elapsed = performance.now() - start;
    stop();
    assert.equal(total, count * (count / size + 1));
    assert.equal(runs, count / size + 1);
    if (round >= 4) samples[i].push(count / elapsed / 1000);
  }
}
for (const [i, name] of names.entries()) {
  console.log(name, samples[i].sort((a, b) => a - b)[5].toFixed(2), "million writes/s, batch size", size);
}

// Run in a separate process with explicit GC. Keep the sources alive across
// teardown so an unused WeakMap entry cannot disappear with its key.
import assert from "node:assert/strict";
import { createSignal, flush } from "@solidjs/signals";
import { subscribeTo } from "../dist/signal.js";

const count = 20_000;
const sources = Array.from({ length: count }, () => createSignal(0));
function used() {
  Bun.gc(true);
  Bun.gc(true);
  return process.memoryUsage().heapUsed;
}

let updates = 0;
const before = used();
const stops = sources.map(([read]) => subscribeTo(read)(() => { updates++; }));
flush();
const mounted = used();
for (const stop of stops) stop();
stops.length = 0;
flush();
const after = used();
for (const [, write] of sources) write(1);
flush();
assert.equal(updates, 0);
console.log("Approximate extra heap bytes per live source", {
  subscribed: Math.round((mounted - before) / count),
  afterCleanup: Math.round((after - before) / count),
});

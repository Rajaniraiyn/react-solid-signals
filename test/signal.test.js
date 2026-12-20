import assert from "node:assert/strict";
import { test } from "node:test";
import { createSignal, createMemo, flush } from "@solidjs/signals";
import { Window } from "happy-dom";
import { createElement as h, StrictMode, act } from "react";
import { useSignal, useSignalSelector, useSignalValue } from "react-async-signals";

test("shared subscriptions survive StrictMode, source changes and partial unmounts", async () => {
  globalThis.window = new Window();
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createRoot } = await import("react-dom/client");
  const element = document.createElement("div");
  const root = createRoot(element);
  const a = createSignal(1);
  const b = createSignal(2);
  let reads = 0;
  const read = () => { reads++; return a[0](); };
  const doubled = createMemo(() => b[0]() * 2);
  function Reader({ source }) { return h("span", null, useSignalValue(source)); }
  const tree = (source, show) => h(StrictMode, null,
    h(Reader, { source }), show && h(Reader, { source: read }));
  try {
    await act(() => root.render(tree(read, true)));
    assert.equal(element.textContent, "11");
    await act(() => root.render(tree(doubled, true)));
    await act(() => { a[1](3); b[1](5); flush(); });
    assert.equal(element.textContent, "103");
    await act(() => root.render(tree(doubled, false)));
    const before = reads;
    await act(() => { a[1](10); flush(); });
    assert.equal(reads, before);
    assert.equal(element.textContent, "10");
  } finally {
    await act(() => root.unmount());
    await window.happyDOM.close();
  }
});

test("preserves the Solid setter, batches writes and skips equal selections", async () => {
  globalThis.window = new Window();
  globalThis.document = window.document;
  const { createRoot } = await import("react-dom/client");
  const element = document.createElement("div");
  const root = createRoot(element);
  const state = createSignal({ id: 1, name: "Ada" });
  let writes;
  let renders = 0;
  function Editor() {
    const [value, set] = useSignal(state);
    writes = set;
    return value.name;
  }
  function Selection() {
    renders++;
    const item = useSignalSelector(state[0], s => ({ id: s.id }), (a, b) => a.id === b.id);
    return item.id;
  }
  try {
    await act(() => root.render(h("div", null, h(Editor), h(Selection))));
    assert.equal(writes, state[1]);
    await act(() => { writes(s => ({ ...s, name: "Grace" })); flush(); });
    assert.equal(element.textContent, "Grace1");
    assert.equal(renders, 1);
    await act(() => { writes({ id: 2, name: "a" }); writes({ id: 3, name: "b" }); flush(); });
    assert.equal(element.textContent, "b3");
    assert.equal(renders, 2);
  } finally {
    await act(() => root.unmount());
    await window.happyDOM.close();
  }
});

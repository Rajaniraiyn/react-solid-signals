import assert from "node:assert/strict";
import { test } from "node:test";
import { createSignal, createMemo, flush } from "@solidjs/signals";
import { Window } from "happy-dom";
import { createElement as h, StrictMode, act } from "react";
import { useSignal, useSignalSelector, useSignalValue } from "@rajaniraiyn/react-solid-signals";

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

test("a shared signal transitions between one and many readers without duplicate effects", async () => {
  const { Activity } = await import("react");
  globalThis.window = new Window();
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createRoot } = await import("react-dom/client");
  const element = document.createElement("div");
  const root = createRoot(element);
  const [value, set] = createSignal(0);
  let reads = 0;
  const read = () => { reads++; return value(); };
  function Row() { return useSignal(read); }
  const tree = (count, mode = "visible") => h(Activity, { mode },
    Array.from({ length: count }, (_, i) => h(Row, { key: i })));
  try {
    for (const count of [1, 3, 2, 1, 2]) {
      await act(() => root.render(tree(count)));
      await act(() => { set(n => n + 1); flush(); });
      assert.equal(element.textContent, String(value()).repeat(count));
    }
    await act(() => root.render(tree(2, "hidden")));
    const before = reads;
    await act(() => { set(42); flush(); });
    assert.equal(reads, before);
    await act(() => root.render(tree(2)));
    assert.equal(element.textContent, "4242");
  } finally {
    await act(() => root.unmount());
    await window.happyDOM.close();
  }
});

test("Solid store path reads follow dynamic dependencies and skip irrelevant writes", async () => {
  const { createStore } = await import("@solidjs/signals");
  globalThis.window = new Window();
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createRoot } = await import("react-dom/client");
  const element = document.createElement("div");
  const root = createRoot(element);
  const [profile, change] = createStore({ first: "Ada", last: "Lovelace", full: false });
  const read = () => profile.full ? profile.last : profile.first;
  let renders = 0;
  function Profile() { renders++; return useSignal(read); }
  try {
    await act(() => root.render(h(Profile)));
    await act(() => { change(draft => { draft.last = "Byron"; }); flush(); });
    assert.equal(renders, 1);
    await act(() => { change(draft => { draft.full = true; }); flush(); });
    assert.equal(element.textContent, "Byron");
    await act(() => { change(draft => { draft.first = "Augusta"; }); flush(); });
    assert.equal(renders, 2);
  } finally {
    await act(() => root.unmount());
    await window.happyDOM.close();
  }
});

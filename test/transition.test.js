import assert from "node:assert/strict";
import { test } from "node:test";
import { Window } from "happy-dom";
import { Suspense, act, createElement as h, startTransition, useLayoutEffect, useState } from "react";
import { createSignal, flush } from "@solidjs/signals";
import { createResource, useResource, useSignal } from "@rajaniraiyn/react-solid-signals";

test("a suspended route keeps observing the current signal until the new route commits", async () => {
  globalThis.window = new Window();
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createRoot } = await import("react-dom/client");
  const target = document.createElement("div");
  const root = createRoot(target);
  const [count, setCount] = createSignal(0);
  const first = createResource(async () => "first");
  const gate = Promise.withResolvers();
  const second = createResource(() => gate.promise);
  const commits = [];
  let navigate;
  function Page({ route }) {
    const n = useSignal(count);
    const label = useResource(route);
    const text = label + n;
    useLayoutEffect(() => { commits.push(text); }, [text]);
    return text;
  }
  function App() {
    const [route, setRoute] = useState(first);
    navigate = setRoute;
    return h(Suspense, { fallback: "waiting" }, h(Page, { route }));
  }
  try {
    await first.ready;
    await act(() => root.render(h(App)));
    await act(() => startTransition(() => navigate(second)));
    assert.equal(target.textContent, "first0");
    await act(() => { setCount(1); flush(); });
    assert.equal(target.textContent, "first1");
    await act(async () => { gate.resolve("second"); await second.ready; });
    assert.equal(target.textContent, "second1");
    assert.deepEqual(commits, ["first0", "first1", "second1"]);
  } finally {
    await act(() => root.unmount());
    first.dispose();
    second.dispose();
    await window.happyDOM.close();
  }
});

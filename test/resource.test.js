import assert from "node:assert/strict";
import { test } from "node:test";
import { createSignal, onCleanup } from "@solidjs/signals";
import { Component, createElement as h, Suspense, act, useEffect } from "react";
import { renderToReadableStream } from "react-dom/server";
import { Window } from "happy-dom";
import { createResource, useResource } from "@rajaniraiyn/react-solid-signals";

function View({ resource }) {
  return h("strong", null, useResource(resource));
}
function tree(resource) {
  return h(Suspense, { fallback: "waiting" }, h(View, { resource }));
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test("streaming SSR isolates concurrent requests and resolves async derivations", async () => {
  async function request(name) {
    const gate = Promise.withResolvers();
    const user = createResource(() => gate.promise);
    const label = createResource(() => user.read().toUpperCase());
    try {
      const stream = await renderToReadableStream(tree(label));
      gate.resolve(name);
      await stream.allReady;
      return await new Response(stream).text();
    } finally {
      label.dispose();
      user.dispose();
    }
  }
  const [a, b] = await Promise.all([request("ada"), request("grace")]);
  assert.match(a, /<strong>ADA<\/strong>/);
  assert.match(b, /<strong>GRACE<\/strong>/);
});

test("Suspense, stale reads, races, error boundary and disposal", async () => {
  globalThis.window = new Window();
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createRoot } = await import("react-dom/client");
  const element = document.createElement("div");
  const errors = [];
  const root = createRoot(element, { onCaughtError: error => errors.push(error.message) });
  class Boundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() { return this.state.failed ? "failed" : this.props.children; }
  }
  const [id, setId] = createSignal(0);
  const gates = Array.from({ length: 4 }, () => Promise.withResolvers());
  let cleanup = 0;
  const resource = createResource(() => {
    onCleanup(() => cleanup++);
    return gates[id()].promise;
  });
  const step = fn => act(async () => { fn(); await tick(); });
  try {
    await step(() => root.render(h(Boundary, null, tree(resource))));
    assert.equal(element.textContent, "waiting");
    await step(() => gates[0].resolve("first"));
    assert.equal(element.textContent, "first");
    await step(() => setId(1));
    assert.equal(element.textContent, "first");
    await step(() => setId(2));
    await step(() => gates[2].resolve("latest"));
    await step(() => gates[1].resolve("obsolete"));
    assert.equal(element.textContent, "latest");
    await step(() => setId(3));
    await step(() => gates[3].reject(Error("offline")));
    assert.equal(element.textContent, "failed");
    assert.deepEqual(errors, ["offline"]);
  } finally {
    await step(() => root.unmount());
    resource.dispose();
    resource.dispose();
    await window.happyDOM.close();
  }
  assert.equal(cleanup, 4);
});

test("hydrates with a transferred snapshot then reads the live client value", async () => {
  globalThis.window = new Window();
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { hydrateRoot } = await import("react-dom/client");
  const server = createResource(async () => "server");
  const network = Promise.withResolvers();
  const client = createResource(() => network.promise);
  const element = document.createElement("div");
  const errors = [];
  let root;
  try {
    const stream = await renderToReadableStream(tree(server));
    await stream.allReady;
    element.innerHTML = await new Response(stream).text();
    const node = element.querySelector("strong");
    assert.equal(node.textContent, "server");
    const initial = JSON.parse(JSON.stringify(server.getSnapshot()));
    let committed = false;
    function Client() {
      useEffect(() => { committed = true; }, []);
      return h("strong", null, useResource(client, () => initial));
    }
    await act(async () => {
      root = hydrateRoot(element, h(Suspense, { fallback: "waiting" }, h(Client)), {
        onRecoverableError: error => errors.push(error.message),
      });
      await tick();
    });
    assert.deepEqual(errors, []);
    assert.equal(element.querySelector("strong"), node);
    assert.equal(committed, true);
    assert.equal(node.textContent, "server");
    await act(async () => { network.resolve("live"); await tick(); });
    assert.equal(node.textContent, "live");
  } finally {
    await act(async () => root?.unmount());
    client.dispose();
    server.dispose();
    await window.happyDOM.close();
  }
});

test("streams async iterables and unsubscribes without disposing the producer", async () => {
  const gate = Promise.withResolvers();
  const data = createResource(async function* () {
    yield 1;
    await gate.promise;
    yield 2;
  });
  const seen = [];
  const unsubscribe = data.subscribe(() => seen.push(data.getSnapshot().value));
  await data.ready;
  unsubscribe();
  gate.resolve();
  await tick();
  assert.deepEqual(seen, [1]);
  assert.deepEqual(data.getSnapshot(), { status: "success", value: 2 });
  data.dispose();
});

test("refresh uses the original Solid memo and retains the last committed value", async () => {
  const { refresh } = await import("@solidjs/signals");
  const gate = Promise.withResolvers();
  let calls = 0;
  const data = createResource(async () => ++calls === 1 ? "first" : gate.promise);
  await data.ready;
  const initial = data.getSnapshot();
  const done = refresh(data.read);
  assert.equal(data.getSnapshot(), initial);
  gate.resolve("next");
  await done;
  assert.deepEqual(data.getSnapshot(), { status: "success", value: "next" });
  data.dispose();
});

test("disposal releases pending readers and ignores late results", async () => {
  const gate = Promise.withResolvers();
  const data = createResource(() => gate.promise);
  assert.equal(data.getSnapshot().status, "pending");
  data.dispose();
  await data.ready;
  const state = data.getSnapshot();
  assert.equal(state.status, "error");
  gate.resolve(10);
  await tick();
  assert.equal(data.getSnapshot(), state);
});

test("streaming SSR retries a pending transferred snapshot against the live resource", { timeout: 3000 }, async () => {
  const gate = Promise.withResolvers();
  const resource = createResource(() => gate.promise);
  const initial = resource.getSnapshot();
  function Content() { return useResource(resource, () => initial); }
  try {
    const stream = await renderToReadableStream(h(Suspense, { fallback: "waiting" }, h(Content)));
    gate.resolve("settled");
    await stream.allReady;
    assert.match(await new Response(stream).text(), /settled/);
  } finally {
    resource.dispose();
  }
});

test("preloaded data renders synchronously without a client-rendering fallback", async () => {
  const { renderToString } = await import("react-dom/server");
  const data = createResource(async () => "preloaded");
  try {
    await data.ready;
    const html = renderToString(tree(data));
    assert.match(html, /<strong>preloaded<\/strong>/);
    assert.doesNotMatch(html, /waiting|<template/);
  } finally {
    data.dispose();
  }
});

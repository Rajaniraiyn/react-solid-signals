import assert from "node:assert/strict";
import { Window } from "happy-dom";
globalThis.window = new Window();
globalThis.document = window.document;
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);

const { default: React } = await import("react");
const { createElement: h, Suspense, version } = React;
const { createSignal, flush } = await import("@solidjs/signals");
const { useSignal, useSignalSelector, useResource, createResource, useResourceState } =
  await import("@rajaniraiyn/react-solid-signals");
const container = document.createElement("div");
const { createRoot } = await import("react-dom/client");
const root = createRoot(container);
const source = createSignal({ n: 0, other: 0 });
let update;
let renders = 0;
function Counter() {
  const [value, set] = useSignal(source);
  update = set;
  return h("b", null, value.n);
}
function Slice() {
  renders++;
  return useSignalSelector(source[0], value => value.n);
}
const gate = Promise.withResolvers();
const resource = createResource(() => gate.promise);
function Async() { return useResource(resource); }
function Status() { return useResourceState(resource).status; }
async function expectText(expected) {
  for (let i = 0; i < 100 && container.textContent !== expected; i++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.equal(container.textContent, expected);
}
try {
  root.render(h("div", null, h(Counter), h(Slice)));
  await expectText("00");
  await new Promise(resolve => setTimeout(resolve, 30));
  const initialRenders = renders;
  update(v => ({ ...v, other: 1 }));
  flush();
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(renders, initialRenders);
  assert.equal(source[0]().other, 1);
  source[1]({ n: 2, other: 1 });
  flush();
  await expectText("22");
  root.render(h("div", null, h(Status), h(Suspense, { fallback: "..." }, h(Async))));
  await expectText("pending...");
  gate.resolve("done");
  await expectText("successdone");
  await testStream();
  console.log("Passed", version);
} finally {
  root.unmount();
  resource.dispose();
  await window.happyDOM.close();
}

async function testStream() {
  const { renderToString, renderToPipeableStream } = await import("react-dom/server.node");
  const { PassThrough } = await import("node:stream");
  const { text } = await import("node:stream/consumers");
  const gate = Promise.withResolvers();
  const data = createResource(() => gate.promise);
  const output = new PassThrough();
  const loaded = createResource(async () => "ready");
  await loaded.ready;
  try {
    const content = renderToString(h(Suspense, { fallback: "waiting" }, h(() => useResource(loaded))));
    assert.match(content, /ready/);
    assert.doesNotMatch(content, /waiting|<template/);
  } finally {
    loaded.dispose();
  }
  function Message() { return h("b", null, useResource(data)); }
  try {
    const stream = renderToPipeableStream(
      h(Suspense, { fallback: "waiting" }, h(Message)),
      {
        onShellReady() { gate.resolve("streamed"); },
        onAllReady() { stream.pipe(output); },
        onError(error) { output.destroy(error); },
      },
    );
    const markup = await text(output);
    assert.match(markup, /<b>streamed<\/b>/);
    const initial = JSON.parse(JSON.stringify(data.getSnapshot()));
    const client = createResource(async () => "live");
    const el = document.createElement("div");
    el.innerHTML = markup;
    const original = el.querySelector("b");
    function Client() { return h("b", null, useResource(client, () => initial)); }
    const errors = [];
    const { hydrateRoot } = await import("react-dom/client");
    const hydrated = hydrateRoot(el, h(Suspense, { fallback: "waiting" }, h(Client)), {
      onRecoverableError: error => errors.push(error.message),
    });
    try {
      for (let i = 0; i < 100 && el.textContent !== "live"; i++) {
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      assert.deepEqual(errors, []);
      assert.equal(el.querySelector("b"), original);
      assert.equal(el.textContent, "live");
    } finally {
      hydrated.unmount();
      client.dispose();
    }
  } finally {
    data.dispose();
  }
}

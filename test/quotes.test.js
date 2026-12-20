import assert from "node:assert/strict";
import { test } from "node:test";
import { Window } from "happy-dom";
import { act, createElement, Suspense, useLayoutEffect } from "react";
import { createCheckout } from "../examples/quotes/checkout.js";
import * as react from "../examples/quotes/react.js";
import * as react19 from "../examples/quotes/react19.js";
import * as query from "../examples/quotes/query.js";
import * as solid from "../examples/quotes/solid.js";

globalThis.window = new Window();
globalThis.document = window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import("react-dom/client");
const tick = () => new Promise(resolve => setTimeout(resolve, 10));

for (const [name, { createQuotes }] of Object.entries({ react, react19, solid, query })) {
  test(name + " keeps the last quote, ignores a late reply, retries and cleans up", async () => {
    const calls = [];
    const route = createQuotes((currency, signal) => {
      // Simulate a transport which receives abort but delivers the response anyway.
      const gate = Promise.withResolvers();
      calls.push({ currency, signal, ...gate });
      return gate.promise;
    });
    const el = document.createElement("div");
    const root = createRoot(el);
    let current;
    function View() {
      const result = route.useQuote();
      useLayoutEffect(() => { current = result; });
      return result.error?.message ?? result.data?.currency ?? "loading";
    }
    const step = async fn => {
      await act(async () => { fn(); await tick(); });
      await act(tick);
    };
    try {
      await step(() => root.render(createElement(Suspense, { fallback: "loading" }, createElement(View))));
      assert.equal(el.textContent, "loading");
      await step(() => calls[0].resolve({ currency: "EUR" }));
      assert.equal(el.textContent, "EUR");
      await step(() => current.select("GBP"));
      assert.equal(el.textContent, "EUR");
      await step(() => current.select("JPY"));
      assert.ok(calls[1].signal.aborted);
      await step(() => calls[2].resolve({ currency: "JPY" }));
      await step(() => calls[1].resolve({ currency: "GBP" }));
      assert.equal(el.textContent, "JPY");
      await step(() => current.select("INR"));
      await step(() => calls[3].reject(new Error("offline")));
      assert.equal(el.textContent, "offline");
      await step(() => current.retry());
      await step(() => calls[4].reject(new Error("again")));
      assert.equal(el.textContent, "again");
      await step(() => current.retry());
      await step(() => calls[5].resolve({ currency: "INR" }));
      assert.equal(el.textContent, "INR");
      await step(() => current.select("CAD"));
      assert.deepEqual(calls.map(c => c.currency), ["EUR","GBP","JPY","INR","INR","INR","CAD"]);
    } finally {
      await act(() => root.unmount());
      route.dispose?.();
    }
    assert.ok(calls.at(-1).signal.aborted);
  });
}

test("Solid reuses the same async quote in a downstream calculation", async () => {
  const calls = [];
  const checkout = createCheckout((currency, signal) => {
    const gate = Promise.withResolvers();
    calls.push({ currency, signal, ...gate });
    return gate.promise;
  });
  const { quotes, total, setAmount } = checkout;
  const el = document.createElement("div");
  const root = createRoot(el);
  let select;
  function Picker() {
    const result = quotes.useQuote();
    useLayoutEffect(() => { select = result.select; });
    return result.data?.currency;
  }
  try {
    await act(async () => { root.render(createElement(Picker)); });
    assert.equal(total.getSnapshot().status, "pending");
    await act(async () => {
      calls[0].resolve({ currency: "EUR", rate: 0.9 });
      await total.ready;
    });
    assert.equal(el.textContent, "EUR");
    assert.deepEqual(total.read(), { currency: "EUR", value: 90 });
    setAmount(200);
    await tick();
    assert.deepEqual(total.read(), { currency: "EUR", value: 180 });
    assert.equal(calls.length, 1);
    await act(async () => { select("JPY"); await tick(); });
    assert.equal(total.getSnapshot().value.currency, "EUR");
    await act(async () => {
      calls[1].resolve({ currency: "JPY", rate: 150 });
      await tick();
    });
    assert.equal(el.textContent, "JPY");
    assert.deepEqual(total.read(), { currency: "JPY", value: 30000 });
    assert.equal(calls.length, 2);
  } finally {
    await act(() => root.unmount());
    checkout.dispose();
    await window.happyDOM.close();
  }
});

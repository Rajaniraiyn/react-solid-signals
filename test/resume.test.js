import assert from "node:assert/strict";
import { test } from "bun:test";
import { createElement as h, Suspense } from "react";
import { prerender } from "react-dom/static.browser";
import { resume } from "react-dom/server.browser";
import { createResource, useResource } from "@rajaniraiyn/react-solid-signals";

function Page({ resource }) {
  return h("article", null, h("header", null, "static shell"),
    h(Suspense, { fallback: "loading" }, h(Body, { resource })));
}
function Body({ resource }) {
  return h("strong", null, useResource(resource));
}

test("a prerendered shell resumes with a fresh request and serialized postponed state", async () => {
  const controller = new AbortController();
  const slow = createResource(() => new Promise(() => {}));
  const errors = [];
  const pending = prerender(h(Page, { resource: slow }), {
    signal: controller.signal,
    onError(error) { if (error !== controller.signal.reason) errors.push(error); },
  });
  setImmediate(() => controller.abort());
  const { prelude, postponed } = await pending;
  const html = await new Response(prelude).text();
  slow.dispose();
  assert.match(html, /static shell/);
  assert.match(html, /loading/);
  assert.ok(postponed);

  const live = createResource(async () => "resumed data");
  try {
    const stream = await resume(h(Page, { resource: live }), JSON.parse(JSON.stringify(postponed)), {
      onError(error) { errors.push(error); },
    });
    const body = await new Response(stream).text();
    assert.deepEqual(errors, []);
    assert.match(body, /<strong>resumed data<\/strong>/);
    assert.doesNotMatch(body, /static shell/);
  } finally {
    live.dispose();
  }
});

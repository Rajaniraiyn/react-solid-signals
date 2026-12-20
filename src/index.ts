"use client";

import React, { useSyncExternalStore } from "react";
import type { Resource, ResourceState } from "./resource.js";

export { useSignal, useSignalValue } from "./signal.js";
export { useSignalSelector } from "./selector.js";
export { createResource, type Resource, type ResourceState } from "./resource.js";

/** Observe pending, success or error without suspending. */
export function useResourceState<T>(
  resource: Resource<T>, getServerSnapshot = resource.getSnapshot,
): ResourceState<T> {
  return useSyncExternalStore(resource.subscribe, resource.getSnapshot, getServerSnapshot);
}

const suspended = /* @__PURE__ */ new WeakSet<Resource<unknown>>();

/** Suspend on first load or render transferred data until the client catches up. */
export function useResource<T>(
  resource: Resource<T>, getServerSnapshot?: () => ResourceState<T>,
): T {
  let state = useResourceState(resource, getServerSnapshot);
  // React 19 must see the same promise on retries. A preloaded resource
  // must skip use(promise) entirely for synchronous renderToString.
  const use = React.use;
  if (use && !getServerSnapshot) {
    if (state.status === "pending") suspended.add(resource);
    if (suspended.has(resource)) use(resource.ready);
  }
  if (state.status === "pending" && getServerSnapshot) {
    state = getServerSnapshot();
    // A pending server snapshot cannot settle by itself on an SSR retry.
    if (state.status === "pending") state = resource.getSnapshot();
  }
  if (state.status === "pending") throw resource.ready;
  if (state.status === "error") throw state.error;
  return state.value;
}

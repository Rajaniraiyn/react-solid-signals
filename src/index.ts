"use client";

import React, { useSyncExternalStore } from "react";
import { useSyncExternalStoreWithSelector } from "use-sync-external-store/with-selector";
import {
  createEffect, createRoot, untrack, type Accessor, type Signal, type Setter,
} from "@solidjs/signals";
import type { Resource, ResourceState } from "./resource.js";
export { createResource, type Resource, type ResourceState } from "./resource.js";

type Listener = () => void;
type Subscribe = (notify: Listener) => () => void;
const subscriptions = new WeakMap<Accessor<unknown>, Subscribe>();

// No Solid owner or listener collection until the first React commit.
function subscribeTo(read: Accessor<unknown>): Subscribe {
  const cached = subscriptions.get(read);
  if (cached) return cached;
  let dispatch: Listener | undefined;
  let shared: Set<Listener> | undefined;
  let dispose: Listener | undefined;
  const subscribe: Subscribe = notify => {
    if (!dispatch) {
      // A single reader needs no Set or iterator on the update path.
      dispatch = notify;
      dispose = createRoot(stop => {
        // React checks the snapshot on subscribe. Avoid a second initial
        // notification and keep its snapshot reads outside Solid tracking.
        const notifyReact = () => { if (dispatch) untrack(dispatch); };
        createEffect(
          () => { read(); },
          { effect: notifyReact, error: notifyReact },
          { sync: true, defer: true },
        );
        return stop;
      });
    } else if (shared) {
      shared.add(notify);
    } else {
      const listeners = new Set([dispatch, notify]);
      shared = listeners;
      dispatch = () => { for (const listener of listeners) listener(); };
    }
    return () => {
      if (shared) {
        if (shared.delete(notify) && shared.size === 1) {
          dispatch = shared.values().next().value;
          shared = undefined;
        }
      } else if (dispatch === notify) {
        const stop = dispose!;
        dispose = dispatch = undefined;
        stop();
      }
    };
  };
  subscriptions.set(read, subscribe);
  return subscribe;
}

/** Read a synchronous Solid accessor with a stable snapshot. */
export function useSignalValue<T>(read: Accessor<T>, getServerSnapshot = read): T {
  return useSyncExternalStore(subscribeTo(read), read, getServerSnapshot);
}

/** Pass a Solid tuple for [value, setter], or an accessor for just the value. */
export function useSignal<T>(source: Signal<T>, getServerSnapshot?: Accessor<T>): [T, Setter<T>];
export function useSignal<T>(source: Accessor<T>, getServerSnapshot?: Accessor<T>): T;
export function useSignal<T>(
  source: Signal<T> | Accessor<T>, getServerSnapshot?: Accessor<T>,
): T | [T, Setter<T>] {
  const value = useSignalValue(typeof source === "function" ? source : source[0], getServerSnapshot);
  return typeof source === "function" ? value : [value, source[1]];
}

/** Derive a slice without rerendering for unrelated changes to the source. */
export function useSignalSelector<T, S>(
  read: Accessor<T>, select: (value: T) => S,
  equal?: (previous: S, next: S) => boolean, getServerSnapshot = read,
): S {
  return useSyncExternalStoreWithSelector(subscribeTo(read), read, getServerSnapshot, select, equal);
}

/** Observe pending, success or error without suspending. */
export function useResourceState<T>(
  resource: Resource<T>, getServerSnapshot = resource.getSnapshot,
): ResourceState<T> {
  return useSyncExternalStore(resource.subscribe, resource.getSnapshot, getServerSnapshot);
}

// Access via the default export because React 18 has no named "use" export.
const use = React.use;
const suspended = new WeakSet<Resource<unknown>>();

/** Suspend on first load or render transferred data until the client catches up. */
export function useResource<T>(
  resource: Resource<T>, getServerSnapshot?: () => ResourceState<T>,
): T {
  let state = useResourceState(resource, getServerSnapshot);
  // React 19 must see the same promise on retries. A preloaded resource
  // must skip use(promise) entirely for synchronous renderToString.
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

"use client";

import * as React from "react";
import { useSyncExternalStore } from "use-sync-external-store/shim";
import { useSyncExternalStoreWithSelector } from "use-sync-external-store/shim/with-selector";
import {
  createEffect, createRoot, untrack, type Accessor, type Signal, type Setter,
} from "@solidjs/signals";
import type { Resource, ResourceState } from "./resource.js";
export { createResource, type Resource, type ResourceState } from "./resource.js";

type Listener = () => void;
type Subscribe = (notify: Listener) => () => void;
const subscriptions = new WeakMap<Accessor<unknown>, Subscribe>();

// Create the Solid owner only after React commits. Share it across consumers.
function subscribeTo(read: Accessor<unknown>): Subscribe {
  const cached = subscriptions.get(read);
  if (cached) return cached;
  const listeners = new Set<Listener>();
  let dispose: Listener | undefined;
  const subscribe: Subscribe = notify => {
    listeners.add(notify);
    if (!dispose) {
      dispose = createRoot(stop => {
        // React reads the snapshot synchronously inside each listener.
        // Keep those reads out of Solid's effect and let React surface errors.
        const notifyReact = () => untrack(() => {
          for (const listener of listeners) listener();
        });
        createEffect(() => { read(); }, { effect: notifyReact, error: notifyReact });
        return stop;
      });
    }
    return () => {
      if (listeners.delete(notify) && !listeners.size) {
        dispose!();
        dispose = undefined;
      }
    };
  };
  subscriptions.set(read, subscribe);
  return subscribe;
}

/** Read a synchronous Solid signal or memo. Snapshots must be referentially stable. */
export function useSignalValue<T>(read: Accessor<T>, getServerSnapshot = read): T {
  return useSyncExternalStore(subscribeTo(read), read, getServerSnapshot);
}

/** Return the current value and Solid's own setter with its batching semantics. */
export function useSignal<T>([read, write]: Signal<T>, getServerSnapshot?: Accessor<T>): [T, Setter<T>] {
  return [useSignalValue(read, getServerSnapshot), write];
}

/** Derive a slice without rerendering for unrelated changes to the source. */
export function useSignalSelector<T, S>(
  read: Accessor<T>, select: (value: T) => S,
  equal?: (previous: S, next: S) => boolean, getServerSnapshot = read,
): S {
  return useSyncExternalStoreWithSelector(subscribeTo(read), read, getServerSnapshot, select, equal);
}

/** Observe the initial pending state, last committed result or error without suspending. */
export function useResourceState<T>(
  resource: Resource<T>, getServerSnapshot = resource.getSnapshot,
): ResourceState<T> {
  return useSyncExternalStore(resource.subscribe, resource.getSnapshot, getServerSnapshot);
}

// Avoid a missing named export in React 16–18 bundlers.
const useReady = Reflect.get(React, "use") as undefined | ((promise: Promise<void>) => void);

/** Suspend on initial load. Keep Solid's last result during subsequent computations. */
export function useResource<T>(resource: Resource<T>, getServerSnapshot = resource.getSnapshot): T {
  // React 19 must see the same promise on retries even after it resolves.
  if (useReady) useReady(resource.ready);
  const state = useResourceState(resource, getServerSnapshot);
  if (state.status === "pending") throw resource.ready;
  if (state.status === "error") throw state.error;
  return state.value;
}

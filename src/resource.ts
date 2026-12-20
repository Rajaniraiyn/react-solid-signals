import {
  createEffect, createMemo, createRoot, untrack,
  type ComputeFunction, type SourceAccessor,
} from "@solidjs/signals";

export type ResourceState<T> =
  | { readonly status: "pending" }
  | { readonly status: "success"; readonly value: T }
  | { readonly status: "error"; readonly error: unknown };

export interface Resource<T> {
  /** The original Solid memo. Use in downstream computations and with refresh(). */
  readonly read: SourceAccessor<T>;
  /** Settles on first value, failure or disposal. Errors live in the snapshot. */
  readonly ready: Promise<void>;
  readonly getSnapshot: () => ResourceState<T>;
  readonly subscribe: (notify: () => void) => () => void;
  readonly dispose: () => void;
}

/** Create outside React render. The request, route or app that owns it must dispose it. */
export function createResource<T>(compute: ComputeFunction<T | undefined, T>): Resource<T> {
  return createRoot(dispose => {
    let listeners: Set<() => void> | undefined;
    let ready: Promise<void> | undefined;
    let resolve: (() => void) | undefined;
    let state: ResourceState<T> = { status: "pending" };
    let closed = false;

    function dispatch() {
      if (listeners) for (const notify of listeners) notify();
    }

    function publish(next: ResourceState<T>) {
      if (closed) return;
      state = next;
      resolve?.();
      resolve = undefined;
      if (listeners?.size) untrack(dispatch);
    }

    const read = createMemo<T>(compute);
    createEffect(() => read(), {
      effect(value) { publish({ status: "success", value }); },
      error(error) { publish({ status: "error", error }); },
    });

    return {
      read,
      // Non-suspending consumers never need a promise.
      get ready() {
        return ready ??= state.status === "pending"
          ? new Promise<void>(done => { resolve = done; })
          : Promise.resolve();
      },
      getSnapshot: () => state,
      subscribe(notify) {
        if (closed) return () => {};
        const active = listeners ??= new Set();
        active.add(notify);
        return () => { active.delete(notify); };
      },
      dispose() {
        if (closed) return;
        closed = true;
        const pending = state.status === "pending";
        if (pending) {
          state = { status: "error", error: new Error("Resource disposed") };
          resolve?.();
          resolve = undefined;
        }
        try {
          dispose();
        } finally {
          if (pending) untrack(dispatch);
          listeners?.clear();
        }
      },
    };
  });
}

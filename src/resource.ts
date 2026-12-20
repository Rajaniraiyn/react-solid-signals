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
    const listeners = new Set<() => void>();
    let resolve!: () => void;
    const ready = new Promise<void>(done => { resolve = done; });
    let state: ResourceState<T> = { status: "pending" };
    let closed = false;

    function publish(next: ResourceState<T>) {
      if (closed) return;
      if (state.status === "pending") resolve();
      state = next;
      untrack(() => {
        for (const notify of listeners) notify();
      });
    }

    const read = createMemo<T>(compute);
    createEffect(() => read(), {
      effect(value) { publish({ status: "success", value }); },
      error(error) { publish({ status: "error", error }); },
    });

    return {
      read,
      ready,
      getSnapshot: () => state,
      subscribe(notify) {
        if (closed) return () => {};
        listeners.add(notify);
        return () => { listeners.delete(notify); };
      },
      dispose() {
        if (closed) return;
        closed = true;
        if (state.status === "pending") {
          state = { status: "error", error: new Error("Resource disposed") };
          resolve();
        }
        try {
          dispose();
        } finally {
          for (const notify of listeners) notify();
          listeners.clear();
        }
      },
    };
  });
}

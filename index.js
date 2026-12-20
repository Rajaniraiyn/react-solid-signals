import { createEffect, createMemo, createRoot } from "@solidjs/signals";
import { use, useSyncExternalStore } from "react";

// Construct outside rendering, once per route or server request. The caller
// owns disposal because a component can suspend before it ever mounts.
export function createResource(compute) {
  return createRoot(dispose => {
    const listeners = new Set();
    const ready = Promise.withResolvers();
    let snapshot;
    let closed = false;

    function publish(next) {
      if (closed) return;
      const initial = !snapshot;
      snapshot = next;
      if (initial) ready.resolve();
      for (const notify of listeners) notify();
    }

    const read = createMemo(compute);
    createEffect(() => read(), {
      effect(value) { publish({ value }); },
      error(error) { publish({ error }); },
    });

    return {
      read,
      ready: ready.promise,
      getSnapshot: () => snapshot,
      subscribe(notify) {
        if (closed) throw Error("Resource disposed");
        listeners.add(notify);
        return () => listeners.delete(notify);
      },
      dispose() {
        if (closed) return;
        listeners.clear();
        if (!snapshot) publish({ error: new Error("Resource disposed") });
        closed = true;
        dispose();
      },
    };
  });
}

export function useResource(resource, getServerSnapshot = resource.getSnapshot) {
  use(resource.ready);
  const result = useSyncExternalStore(resource.subscribe, resource.getSnapshot, getServerSnapshot);
  if ("error" in result) throw result.error;
  return result.value;
}

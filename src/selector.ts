import type { Accessor } from "@solidjs/signals";
import { useSyncExternalStoreWithSelector } from "use-sync-external-store/with-selector";
import { subscribeTo } from "./signal.js";

/** Derive a slice without rerendering for unrelated changes to the source. */
export function useSignalSelector<T, S>(
  read: Accessor<T>, select: (value: T) => S,
  equal?: (previous: S, next: S) => boolean, getServerSnapshot = read,
): S {
  return useSyncExternalStoreWithSelector(subscribeTo(read), read, getServerSnapshot, select, equal);
}

import { useSyncExternalStore } from "react";
import {
  createEffect, createRoot, untrack, type Accessor, type Signal, type Setter,
} from "@solidjs/signals";

type Listener = () => void;
type Subscribe = (notify: Listener) => () => void;
const subscriptions = new WeakMap<Accessor<unknown>, Subscribe>();

// No Solid owner or listener collection until the first React commit.
export function subscribeTo(read: Accessor<unknown>): Subscribe {
  return subscriptions.get(read) ?? createSubscription(read);
}

function createSubscription(read: Accessor<unknown>): Subscribe {
  let dispatch: Listener | undefined;
  let shared: Set<Listener> | undefined;
  let dispose: Listener | undefined;
  function subscribe(notify: Listener): Listener {
    if (!dispatch) {
      // Several renders can start before the first commits. Join whichever
      // subscription actually mounted, including after an Activity reconnect.
      const current = subscriptions.get(read);
      if (current) return current(notify);
      subscriptions.set(read, subscribe);
      dispatch = notify;
      dispose = createRoot(stop => {
        // Track only the accessor. React checks the initial snapshot itself.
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
        subscriptions.delete(read);
        const stop = dispose!;
        dispose = dispatch = undefined;
        stop();
      }
    };
  }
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
  const readOnly = typeof source === "function";
  const value = useSignalValue(readOnly ? source : source[0], getServerSnapshot);
  return readOnly ? value : [value, source[1]];
}

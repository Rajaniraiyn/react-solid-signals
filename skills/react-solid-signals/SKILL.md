---
name: react-solid-signals
description: Integrate or debug @rajaniraiyn/react-solid-signals with @solidjs/signals 2 in React 18 or 19. Use for Solid accessors, stores, async resources, Suspense, transitions and SSR in React components.
---

# React Solid Signals

Check the installed package name and version first. The unscoped npm package
`react-solid-signals` has a different API. Use one shared copy of React and
`@solidjs/signals`. Keep the existing state owner unless the task calls for a change.

## Choose the read

- Import `createSignal`, `createMemo`, `createStore`, `refresh` and `onCleanup` from
  `@solidjs/signals`. Import React hooks from `@rajaniraiyn/react-solid-signals`.
- Pass the complete Solid signal tuple to `useSignal(pair)` for [value, setter].
  Pass its getter or a synchronous memo to `useSignal(read)` for the value alone.
  A direct `read()` during React render does not establish a React subscription.
- Keep accessors stable. For a store, subscribe to a path such as
  `const readName = () => profile.name`. Returning the same mutable proxy can
  hide updates. Returning a fresh object on each snapshot can cause a loop.
- Use `useSignalSelector(read, select, equal?)` for a slice of an immutable
  snapshot. Track additional signal reads in a Solid memo, outside the selector.
- Write from events or effects. Solid batches to a microtask. Use functional
  setters for successive updates. Reserve `flush()` for a real synchronous
  integration requirement or deterministic tests.

## Own async work

Create the resource once per route, app or request, outside React render.
A suspended initial render can be discarded before cleanup gets registered.

```tsx
import { createSignal, onCleanup } from "@solidjs/signals";
import { createResource, useResource } from "@rajaniraiyn/react-solid-signals";

function createProfile(initialId: string) {
  const [id, select] = createSignal(initialId);
  const user = createResource(async () => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const res = await fetch("/users/" + encodeURIComponent(id()), {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error("User request failed");
    return res.json() as Promise<{ name: string }>;
  });
  return { user, select, dispose: user.dispose };
}

function Name({ profile }: { profile: ReturnType<typeof createProfile> }) {
  return <span>{useResource(profile.user).name}</span>;
}
```

Read dependencies before the first await. Use `resource.read()` in other
Solid computations. Use `useResource(resource)` under Suspense and an error
boundary, or `useResourceState(resource)` for inline pending, success and error
branches. A refresh may retain the previous success. Handle the promise from
`refresh(resource.read)`, including rejection. Reset the error boundary on retry.

Call `dispose()` when the owner ends, after the last reader or after the server
stream completes or aborts. Do not dispose shared work on an individual
consumer's unmount. Cancellation of network I/O requires an abortable loader.

## Render and verify

- Server-only code imports `createResource` from
  `@rajaniraiyn/react-solid-signals/resource`. Isolate requests. For synchronous
  SSR await `resource.ready` and check `getSnapshot()` for errors.
- Transfer a serializable success snapshot across the server boundary.
  Supply a stable getter for that initial snapshot as the second argument to
  `useResource`. Never serialize the resource or share private state globally.
- For transitions, let React own route selection and Solid own the data.
  An external write remains an external-store update inside `startTransition`.
- Exercise the changed behavior. Useful cases include a slow obsolete response
  arriving last, a failed retry, source changes, cleanup after unmount and
  hydration with newer live data.

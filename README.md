# React Solid Signals

React hooks for [Solid 2 signals](https://github.com/solidjs/solid/tree/main/packages/signals).
Bring an existing signal, memo or async computation to React and React Native.
This is a private development package. Use `npm ci && npm test` locally.
For an app, install a local tarball from `npm pack` alongside React 18 or 19 and
`@solidjs/signals@^2.0.0`. Keep a single copy of each peer in the app.

## Synchronous values

```tsx
import { createSignal, createMemo } from "@solidjs/signals";
import { useSignal } from "@rajaniraiyn/react-solid-signals";

const count = createSignal(0);
const doubled = createMemo(() => count[0]() * 2);

function Counter() {
  const [n, set] = useSignal(count);
  const twice = useSignal(doubled);
  return <button onClick={() => set(v => v + 1)}>{n} × 2 = {twice}</button>;
}
```

`useSignal` returns the original Solid setter. Solid batches writes until a
microtask, so a read immediately after a write can still see the last committed
value. Use Solid's `flush()` when an imperative integration requires it.
To publish React props to an existing Solid signal, call its setter from an
effect with the prop in the dependency list. Avoid writing during render.

- `useSignal(read, getServerSnapshot?)` reads a synchronous accessor or memo.
  `useSignalValue` is the explicit read-only spelling.
  Share its identity to reuse one Solid effect across mounted components.
  Return immutable snapshots that stay referentially stable until data changes.
- `useSignal(tuple, getServerSnapshot?)` reads and writes a Solid signal.
- `useSignalSelector(read, select, equal?, getServerSnapshot?)` compares selected
  results using React's default equality or the supplied comparator. Read other
  reactive dependencies in a Solid memo, since the selector only observes its source.

### Solid stores

A stable accessor tracks the specific store properties it reads. The subscription
follows branches when a dependency changes.

```tsx
import { createStore } from "@solidjs/signals";
import { useSignal } from "@rajaniraiyn/react-solid-signals";

const [profile, update] = createStore({ name: "Ada", visits: 0 });
const readName = () => profile.name;

function Name() {
  return <span>{useSignal(readName)}</span>;
}

// Updating visits leaves Name alone.
update(draft => { draft.visits++; });
```

## Asynchronous values

Create resources in an app, route or request owner outside React render.
A suspended component can be discarded before an effect runs.

```tsx
import { Suspense } from "react";
import { createSignal, onCleanup, refresh } from "@solidjs/signals";
import { createResource, useResource } from "@rajaniraiyn/react-solid-signals";

function createRoute(initialId: number) {
  const [id, setId] = createSignal(initialId);
  const user = createResource(async () => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const response = await fetch("/users/" + id(), { signal: controller.signal });
    if (!response.ok) throw Error("Cannot load user");
    return await response.json() as { name: string };
  });
  return { user, setId, reload: () => refresh(user.read), dispose: user.dispose };
}

function Profile({ route }: { route: ReturnType<typeof createRoute> }) {
  return <strong>{useResource(route.user).name}</strong>;
}

// Place an error boundary above this subtree for failed loads.
function Page({ route }: { route: ReturnType<typeof createRoute> }) {
  return <Suspense fallback="Loading…"><Profile route={route} /></Suspense>;
}
```

- `createResource(compute)` creates a Solid memo and an effect in a dedicated
  root. The computation can return a value, promise or async iterable. Read
  dependencies before the first await. Pass `() => existingMemo()` to adapt a
  memo. The resource's `read` accessor works in other Solid computations.
- `useResource(resource, getServerSnapshot?)` suspends during initial loading
  and throws errors to the nearest React error boundary. On React 19 the bridge
  uses [use](https://react.dev/reference/react/use) with one stable promise.
  Older React clients suspend on the same promise. Solid retains the last
  committed result during refresh. Reset an error boundary after retrying.
- `useResourceState(resource, getServerSnapshot?)` returns a discriminated
  union with status `pending`, `success` (value) or `error` (error) without
  suspending. Pending describes the initial load. A background refresh can
  leave the state at success.
- Call `route.dispose()` after the last consumer unmounts or the request ends.
  Disposal releases the Solid root and wakes pending readers. Unmounting one
  consumer never cancels a shared request. The loader owns transport cancellation.

## Rendering environments

The client entry uses React 18 and 19's native
[`useSyncExternalStore`](https://react.dev/reference/react/useSyncExternalStore).
It imports no DOM renderer. See [the React Native example](scripts/app.js).
Solid scheduling and React transitions remain independent. Use React's
`useDeferredValue` for expensive presentation work.

- **SSR** — In server-only modules import `createResource` from
  `@rajaniraiyn/react-solid-signals/resource`. Create a separate owner for each
  request and dispose it after streaming completes or aborts. For
  `renderToString`, await `resource.ready` before rendering. The promise settles
  on success, failure or disposal. Inspect `getSnapshot()` for the result.
- **Hydration** — Transfer a serializable success snapshot across the boundary.
  Provide a stable getter as the second argument to `useResource`. The component
  can hydrate with the server value while the live client request is pending.
  See [the hydration test](test/resource.test.js).
- **Prerender and resume** — For React 19.2+, persist React's postponed state
  and recreate the same component tree with a fresh request owner at resume
  time. See [the test](test/resume.test.js) and [React's resume documentation](https://react.dev/reference/react-dom/server/resume).
- **Activity and Strict Mode** — React owns subscriptions. The last unmount
  disposes the shared Solid effect. The async resource has its own lifetime.

No request cache or framework data transport is installed. Use an app or
framework owner to share resources and pass serializable data to client components.

## Verification

Use Node 22.12+ and npm. Tests use Happy DOM and Node streams.

- `npm test` builds the package and runs integration tests.
- `npm run test:types` checks inference, including async iterables and setters.
- `npm run test:compat` tests packed installs at React 18.0, 19.0, 19.2 and
  the latest 19.x, covering the Solid 2 minimum and latest compatible runtime.
- `npm run bench` compares standalone reactive graphs.
- `npm run bench:react` compares forced React commits under production builds.

## Performance

Three local production runs on React 19.3.1 and Node 26.15.1 gave these
ranges of median commits per second. These measurements are specific to a
simulated DOM and exclude startup and network latency.

| Workload | React state | Solid signals |
| --- | ---: | ---: |
| Counter, one write | 255–285k | 135–148k |
| Counter, 100 writes per commit | 65–71k | 84–94k |
| Update one of 100 rows | 25–27k parent state with memoized rows, 47–48k local row state | 39–41k |

For local isolated updates, React state was fastest. Signals helped when
batching many writes or avoiding parent list reconciliation. The counter
runs 2,000 forced commits per sample. The list runs 500 and checks the
render count and every final cell. Both benchmarks alternate order and
report the median of nine samples after warmup.

# react-async-signals

React hooks for [Solid 2 signals](https://github.com/solidjs/solid/tree/main/packages/signals).
Bring an existing signal, memo or async computation to React and React Native.
This is a private development package. Use `npm ci && npm test` locally.
For an app, install a local tarball from `npm pack` alongside React and
`@solidjs/signals@^2.0.6`. Keep a single copy of each peer in the app.

## Synchronous values

```tsx
import { createSignal, createMemo } from "@solidjs/signals";
import { useSignal, useSignalValue } from "react-async-signals";

const count = createSignal(0);
const doubled = createMemo(() => count[0]() * 2);

function Counter() {
  const [n, set] = useSignal(count);
  const twice = useSignalValue(doubled);
  return <button onClick={() => set(v => v + 1)}>{n} × 2 = {twice}</button>;
}
```

`useSignal` returns the original Solid setter. Solid batches writes until a
microtask, so a read immediately after a write can still see the last committed
value. Use Solid's `flush()` when an imperative integration requires it.
To publish React props to an existing Solid signal, call its setter from an
effect with the prop in the dependency list. Avoid writing during render.

- `useSignalValue(read, getServerSnapshot?)` subscribes to a synchronous accessor.
  Share its identity to reuse one Solid effect across mounted components.
  Return immutable snapshots that stay referentially stable until data changes.
- `useSignal(tuple, getServerSnapshot?)` reads and writes a Solid signal.
- `useSignalSelector(read, select, equal?, getServerSnapshot?)` compares selected
  results using React's default equality or the supplied comparator. Read other
  reactive dependencies in a Solid memo, since the selector only observes its source.

## Asynchronous values

Create resources in an app, route or request owner outside React render.
A suspended component can be discarded before an effect runs.

```tsx
import { Suspense } from "react";
import { createSignal, onCleanup, refresh } from "@solidjs/signals";
import { createResource, useResource } from "react-async-signals";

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

| Environment | Scope tested |
| --- | --- |
| React 16.8.0 and 17.0.2 | Client rendering, external-store shim and Suspense |
| React 18.0.0, 18.3.1 and 19.3.1 | Client rendering, streaming SSR and hydration |
| React Native 0.89.1 | Android Metro bundle and Hermes bytecode compilation on Linux |

The hooks import no DOM renderer. See [the React Native counter](scripts/app.js).
The root entry is a client module. Server code can import `createResource`
from `react-async-signals/resource` without loading React. Use a separate owner
for every server request and dispose it after the stream completes or aborts.
Transfer serializable success snapshots, never live resources. When the client
can already have newer data, pass a stable getter returning the transferred
snapshot during hydration. See [the hydration test](test/resource.test.js).
React 19's suspending hook waits for the client resource's first settlement.
Use `useResourceState` for explicit loading UI.

The integration uses [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore)
on React 18+ and its shim on older clients. Solid scheduling and React transitions
remain independent. For expensive UI, defer the value with React's
`useDeferredValue`. There is no automatic request cache or framework data transport.

## Verification

Use Node 22.12+ and npm. Tests use Happy DOM and Node streams.

- `npm test` builds the package and runs integration tests.
- `npm run test:types` checks inference, including async iterables and setters.
- `npm run test:compat` installs the packed package in isolated React projects.
- `npm run test:native` builds the packed Android example on Linux x64.
- `npm run bench` compares standalone reactive graphs.
- `npm run bench:react` compares forced React commits under production builds.

In three local runs using React 19.3.1 and Node 26.15.1, the production
counter benchmark gave these ranges of median commits per second.

| Writes per commit | React useState | useSignal |
| --- | ---: | ---: |
| 1 | 759–772k | 369–391k |
| 100 | 173–176k | 227–229k |

Each sample performs 2,000 forced commits and checks the final DOM text.
The benchmark alternates the order, discards four warmups and takes the median
of nine samples. It measures synchronous work in a simulated DOM. It does
not measure user-visible latency, async throughput or device performance.

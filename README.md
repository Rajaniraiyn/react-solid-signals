# React async signals lab

Private prototype using React 19.3.1 and @solidjs/signals 2.0.6. Tested on Node 26.15.1.
Run `npm ci`, `npm test` and `npm run bench`.

Create resources in a request or route owner outside React rendering. Pass them
to components through props or context. Dispose them after the stream completes
or after the last consumer unmounts.

```js
import { createSignal, onCleanup } from "@solidjs/signals";
import { createResource, useResource } from "./index.js";

function createRoute(initialId) {
  const [id, setId] = createSignal(initialId);
  const user = createResource(async () => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const response = await fetch("/users/" + id(), { signal: controller.signal });
    if (!response.ok) throw Error("Cannot load user");
    return response.json();
  });
  return { user, setId, dispose: user.dispose };
}

function Profile({ route }) {
  return useResource(route.user).name;
}
```

Solid tracks reads in the computation and holds the previous result during a
refresh. React consumes one stable promise per resource for initial Suspense,
then reads cached snapshots using useSyncExternalStore. Errors propagate to the
nearest React error boundary. Use a new resource or reset the boundary to retry.
For hydration pass a stable getter for the original serialized success snapshot
as the second argument. See resource.test.js.

## Limits

- No automatic request cache, serialization, eviction or lifecycle management.
  A live client resource must settle before hydration can finish. Fetch cancellation
  requires a loader that supports it. Promise.withResolvers requires a modern runtime.
- Solid batching and React transitions are independent. The adapter does not map
  priorities or give external writes React transition semantics.
- Tests use Node streams and Happy DOM. Real browsers and framework integrations
  still need coverage before release.

## Local measurements

Each run rotates three libraries, warms up four rounds, then reports the median
of eleven rounds of 50,000 writes through one computed and one effect. Both the
effect count and sum must match. Solid flushes once per commit for equivalent
observable work. These measurements exclude React, network and DOM work.

| Runtime | Million writes/s, individual | Million writes/s, batches of 100 |
| --- | ---: | ---: |
| Alien Signals 3.2.1 | 14.59 | 75.28 |
| Preact Signals Core 1.15.0 | 11.96 | 63.16 |
| Solid Signals 2.0.6 | 1.13 | 27.36 |

Keep Alien Signals for synchronous state. Evaluate Solid for its async graph.
A useful next comparison would measure time to first streamed content, refresh
latency and retained resources against React-only loaders under the same workload.

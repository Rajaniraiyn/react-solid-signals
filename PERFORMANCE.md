# React Solid Signals measurements

## Verification

Use Node 22.12+ and npm. Tests use Happy DOM and Node streams.

- `npm test` builds the package and runs integration tests.
- `npm run test:types` checks inference, including async iterables and setters.
- `npm run test:compat` tests packed installs at React 18.0, 19.0, 19.2 and
  the latest 19.x, covering the Solid 2 minimum and latest compatible runtime.
- `npm run bench` compares standalone reactive graphs.
- `npm run bench:react` compares forced React commits under production builds.
- `npm run bench:latency` measures scripted clicks through React layout effects.
- `npm run bench:memory` samples the Node heap with 20,000 live signals.
- `npm run size` checks production ESM tree shaking. Set `DETAILS=1` to list
  the modules included in each consumer bundle.

## Bundle size

All hooks remain available as named imports. Only the selector needs React's
selector helper. The state and Suspense hooks consume a resource through its
external-store interface, so neither hook by itself needs the Solid runtime.
Creating a resource or signal in the same client bundle adds that runtime.

| Consumer imports | Gzipped bytes |
| --- | ---: |
| Solid `createSignal` alone | 9,968 |
| Solid `createSignal` plus `useSignal` | 11,017 |
| `useResourceState` alone | 136 |
| `useResource` alone | 255 |
| All package exports | 12,262 |

Measured with esbuild 0.28.2, React external, Solid Signals 2.0.6 bundled and
gzip level 9. The Solid scheduler, async handling and graph machinery are
shared by several primitives. Importing one primitive still brings in those
dependencies. The size check also verifies that synchronous readers exclude
the resource factory, Solid stores and selector helper.

## Performance

Three local production runs on React 19.3.1 and Node 26.15.1 gave these
ranges of median commits per second in Happy DOM.

| Workload | React state | Solid signals |
| --- | ---: | ---: |
| Counter, one write | 304–311k | 160–168k |
| Counter, 100 writes per commit | 58–77k | 77–103k |
| Update one of 100 rows | 29–32k parent state with memoized rows, 44–59k local row state | 42–48k |

The counter forces 2,000 commits per sample. The list runs 500 and checks
the render count and every final cell. Both alternate order and report the
median of nine samples after warmup. Each signal commit includes a Solid
flush. Standalone graph writes omit the React render and DOM work.

For an event-driven comparison, bundle `scripts/clicks.js` as production ESM
and run it in a cross-origin isolated browser page with a document body.
It dispatches one click per task, allowing both schedulers to run normally.
In three runs on headless Chromium 159 the median click-to-commit time was
20 µs with React state and 25 µs with signals. Each run measured 8,000 clicks
per implementation after warmup. Timing stops in the layout effect, before
paint. Browser clock granularity was 5 µs.

Local state was fastest for isolated writes. Signals helped batch many writes
and update individual subscribers without reconciling the parent list.
Keep stable accessors local to the owner that needs them. Only mounted
subscriptions occupy the shared cache, and the last unsubscribe releases
the Solid owner. Heap measurements vary with garbage collection and runtime.

## Event latency and cleanup

A separate minimal Solid effect
connected directly to React also took longer than React state in a forced
single-write comparison. The difference includes Solid graph propagation and
React external-store checks. It cannot all be attributed to the adapter.

In three Node runs with the same 20,000 signals kept alive, extra heap after
unsubscribe fell from approximately 160–163 bytes to 15–17 bytes per signal
compared with commit 869b52c. While mounted, the corresponding estimates were
997–1,000 bytes before and 1,017 bytes after. This probe measures subscriptions
and Solid owners, excluding React component trees. Use these estimates for
comparison on the same runtime only.

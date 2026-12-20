# One quote, four implementations

A customer edits a USD amount while waiting for an exchange rate. They switch
currencies twice, the first request finishes last, and a later request fails.
Which parts of this workflow do you have to coordinate by hand?

Run `bun install --frozen-lockfile` and `bun run demo` from the repository root. Open
`artifacts/quotes.html` in a browser. The file includes the production React
build, all four implementations, simulated rates and the source tabs.
It works offline. The demo uses React 19 for the `use` example.

## Try this sequence

1. Wait for the initial EUR quote. Change 100 USD to 200. Every card should
   show 184 EUR with just one request.
2. Click **Race two requests**. GBP takes 1.8 seconds. JPY starts 300 ms
   later and takes 300 ms. All four cards should end at 30,000 JPY. The mock
   deliberately delivers the GBP reply even after receiving an abort signal.
3. Click **Force error**, then **Retry**. All four should recover to 184 EUR.

To use an HTTP endpoint, pass this loader to any of the four factories.
The endpoint should return JSON such as `{ "currency": "EUR", "rate": 0.92 }`.
Use appropriate decimal handling for real monetary amounts.

```js
async function load(currency, signal) {
  const params = new URLSearchParams({ from: "USD", to: currency });
  const response = await fetch("/api/quote?" + params, { signal });
  if (!response.ok) throw new Error("Quote unavailable");
  return response.json();
}
```

## What changed?

| Implementation | Lines | Characters | React commits | Requests | Gzip bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| [React effects](react.js) | 23 | 720 | 10 | 5 | 266 |
| [React 19 use + transition](react19.js) | 20 | 689 | 6 | 5 | 269 |
| [React Solid Signals](solid.js) | 16 | 677 | 6 | 5 | 11,948 |
| [TanStack Query](query.js) | 20 | 654 | 9 | 5 | 10,065 |

The build counts imports, setup, error handling and disposal in each source
file. Blank and comment-only lines are excluded. Character counts include
indentation and intervening line breaks. All versions use the [same UI and
transport](demo.jsx), including an outer Suspense boundary. Those shared
pieces are excluded. Shorter code depends on formatting. Compared with the
effect version, the Solid implementation saved seven lines and 43 characters.

Commits were observed in one production run with React 19.3.1, headless
Chromium 159 and one edit of the amount. Each card counts its own layout
effect, including a committed fallback. Each sent one cancellation signal.
These are counts for this interaction, not timing measurements. Changing the
sequence, editing one digit at a time or revisiting a cached currency can
change them.

The build bundles each implementation separately as browser ESM with
Bun 1.5.0, minifies it and measures gzip level 9. React and React DOM are
external. The Solid and Query numbers include their respective runtimes.
An app already using those dependencies can share them. For an isolated
converter in a React 19 app, the built-in approach has a clear size advantage.

### Who owns the request?

- **Effects.** React stores the selected currency and a retry counter.
  Committing either change triggers the effect. The effect starts a request,
  checks for cancellation in both settlement paths and publishes the result.
  The previous successful value remains on screen while the new request runs.
- **React 19.** The route owns the initial promise and abort controller.
  The handler starts a replacement request in a transition. React keeps the
  previous result visible while `use(pending)` suspends. Failures become values
  so the same inline retry UI works without resetting an error boundary.
- **Solid.** The resource tracks the currency read. Changing the selection
  starts work in Solid. The card subscribes only to the committed resource
  snapshot, so the selection itself doesn't cause a card commit. Solid
  discards obsolete results. The loader still wires up transport cancellation
  with `onCleanup`. The owner calls `dispose()` when the route ends.
- **TanStack Query.** The query key identifies the request, the query function
  receives an abort signal, and `keepPreviousData` bridges key changes. The
  example configures manual retries. Returning to an earlier currency can show
  its cached value during refetch. The other three implementations keep only
  the latest result. An app with an existing QueryClient can omit its setup.

The example models one converter per route. Creating the Solid resource or
initial React 19 promise starts loading before the first component mounts.
The effect and query versions start from the React lifecycle. The counters
exclude the common controls and do not measure time to first result.

## The extra capability is a reusable reactive calculation

For a single component, calculating `amount * data.rate` in React is enough.
If a checkout summary, validation rule and React screen all need the same
quote, the Solid implementation also exposes a native accessor. A second
computation can depend on it without calling a hook or starting another
request. This [checkout example](checkout.js) also runs in the test suite.

```jsx
import { createSignal } from "@solidjs/signals";
import { createResource, useResource } from "@rajaniraiyn/react-solid-signals";
import { createQuotes } from "./solid.js";

// Run once in a route owner. Pass in the same async load(currency, signal)
// used by the converter.
function createCheckout(load) {
  const quotes = createQuotes(load);
  const [amount, setAmount] = createSignal(100);
  const total = createResource(() => {
    const { rate, currency } = quotes.read();
    return { currency, value: amount() * rate };
  });
  return {
    quotes, total, setAmount,
    dispose() {
      total.dispose();
      quotes.dispose();
    },
  };
}

function Summary({ checkout }) {
  const total = useResource(checkout.total);
  return <output>{total.value.toFixed(2)} {total.currency}</output>;
}
```

Render the summary under Suspense and an error boundary. The converter can
keep using `checkout.quotes.useQuote()` for inline errors. Both consumers use
the same upstream request. The calculation runs again when the amount changes
or the quote settles. The [tests](../../test/quotes.test.js) verify one load
for two different amounts, late replies, failed retries and unmount cleanup.

This example does not measure server rendering or replace a query cache.
For one screen with React 19, the promise-based version is already compact.
Choose Solid when the same async dependencies are useful outside React.
Choose a query cache when keyed reuse, invalidation and refetch policy are
central to the application.

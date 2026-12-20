import { startTransition, use, useState } from "react";

export function createQuotes(load) {
  let controller;
  function request(currency) {
    controller?.abort();
    controller = new AbortController();
    return load(currency, controller.signal).then(
      data => ({ data }),
      error => ({ currency, error }),
    );
  }

  const initial = request("EUR");
  function useQuote() {
    const [pending, setPending] = useState(initial);
    const result = use(pending);
    const select = code => startTransition(() => setPending(request(code)));
    return { ...result, select, retry: () => select(result.currency) };
  }

  return { useQuote, dispose: () => controller.abort() };
}

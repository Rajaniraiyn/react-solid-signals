import { createSignal, onCleanup, refresh } from "@solidjs/signals";
import { createResource, useResourceState } from "@rajaniraiyn/react-solid-signals";

export function createQuotes(load) {
  const [currency, select] = createSignal("EUR");
  const quote = createResource(() => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    return load(currency(), controller.signal);
  });

  // The snapshot reports failures, including failed retries.
  const retry = () => refresh(quote.read).catch(() => {});

  function useQuote() {
    const { value: data, error } = useResourceState(quote);
    return { data, error, select, retry };
  }

  return { useQuote, dispose: quote.dispose, read: quote.read };
}

import { useEffect, useReducer, useState } from "react";

export function createQuotes(load) {
  function useQuote() {
    const [currency, select] = useState("EUR");
    const [attempt, retry] = useReducer(n => n + 1, 0);
    const [result, setResult] = useState({});

    useEffect(() => {
      const controller = new AbortController();
      const { signal } = controller;
      load(currency, signal).then(
        data => {
          if (!signal.aborted) setResult({ data });
        },
        error => {
          if (!signal.aborted) setResult({ error });
        },
      );
      return () => controller.abort();
    }, [currency, attempt]);

    return { ...result, select, retry };
  }

  return { useQuote };
}

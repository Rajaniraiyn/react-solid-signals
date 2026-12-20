import { useState } from "react";
import { keepPreviousData, QueryClient, useQuery } from "@tanstack/react-query";

export function createQuotes(load) {
  const client = new QueryClient();

  function useQuote() {
    const [currency, select] = useState("EUR");
    const { data, error, refetch } = useQuery(
      {
        queryKey: ["quote", currency],
        queryFn: ({ signal }) => load(currency, signal),
        placeholderData: keepPreviousData,
        retry: false,
        refetchOnWindowFocus: false,
      },
      client,
    );
    return { data, error, select, retry: refetch };
  }

  return { useQuote, dispose: () => client.clear() };
}

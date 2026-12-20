import { createSignal } from "@solidjs/signals";
import { createResource } from "@rajaniraiyn/react-solid-signals";
import { createQuotes } from "./solid.js";

// Call once in the owner of both the currency picker and the checkout summary.
export function createCheckout(load) {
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

import { Suspense, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createQuotes as react } from "./react.js";
import { createQuotes as react19 } from "./react19.js";
import { createQuotes as solid } from "./solid.js";
import { createQuotes as query } from "./query.js";

const rates = { EUR: 0.92, GBP: 0.78, JPY: 150, INR: 84 };
const methods = { react, react19, solid, query };
const byId = id => document.getElementById(id);
let selected = "EUR";
let amount = 100;
let plan = {};
let locked = false;
const panels = [];

// The clock and request counters stay outside React so instrumentation
// doesn't cause extra component commits. Late replies intentionally ignore abort.
function mount(name, createQuotes) {
  const card = byId(name);
  const root = createRoot(card.querySelector(".result"));
  const stats = { requests: 0, aborted: 0, commits: 0 };
  function record(key) {
    card.querySelector("." + key).textContent = ++stats[key];
  }
  const route = createQuotes((currency, signal) => {
    record("requests");
    const { delay = 500, fail = false } = plan;
    return new Promise((resolve, reject) => {
      const abort = () => record("aborted");
      signal.addEventListener("abort", abort);
      setTimeout(() => {
        signal.removeEventListener("abort", abort);
        if (fail) reject(new Error("Quote unavailable"));
        else resolve({ currency, rate: rates[currency] });
      }, delay);
    });
  });

  const panel = { dispose() { root.unmount(); route.dispose?.(); } };
  function Quote() {
    const [usd, setAmount] = useState(amount);
    const { data, error, select, retry } = route.useQuote();
    useLayoutEffect(() => {
      Object.assign(panel, { select, retry, setAmount });
      record("commits");
    });
    if (error) return <><strong>Request failed</strong><span>Retry to recover</span></>;
    if (!data) return <><strong>Loading…</strong><span>First quote</span></>;
    const converted = (usd * data.rate).toLocaleString("en-US", {
      maximumFractionDigits: 2, minimumFractionDigits: 2,
    });
    return <><strong>{converted} {data.currency}</strong><span>1 USD = {data.rate} {data.currency}</span></>;
  }
  function Fallback() {
    useLayoutEffect(() => { record("commits"); }, []);
    return <><strong>Loading…</strong><span>First quote</span></>;
  }
  root.render(<Suspense fallback={<Fallback />}><Quote /></Suspense>);
  return panel;
}

function request(currency, options = {}) {
  plan = options;
  selected = currency;
  for (const panel of panels) panel.select(currency);
  for (const button of document.querySelectorAll("[data-currency]")) {
    button.setAttribute("aria-pressed", String(button.dataset.currency === currency));
  }
}

function status(message, busy = false, failed = false) {
  byId("status").textContent = message;
  locked = busy;
  for (const button of document.querySelectorAll("#controls button")) {
    button.disabled = busy || (button.id === "retry" ? !failed : failed);
  }
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const next = () => Object.keys(rates).filter(code => code !== selected);
for (const [name, factory] of Object.entries(methods)) panels.push(mount(name, factory));

byId("amount").oninput = event => {
  amount = Math.max(0, Math.min(999999, Number(event.target.value) || 0));
  if (Number(event.target.value) !== amount) event.target.value = String(amount);
  for (const panel of panels) panel.setAmount(amount);
};
byId("controls").onclick = async event => {
  const button = event.target.closest("button");
  if (!button || locked || button.disabled) return;
  const code = button.dataset.currency;
  if (code) {
    if (code === selected) return;
    status("Loading " + code + "… Watch the last quote stay on screen.", true);
    request(code);
    await pause(650);
    status(code + " loaded. Edit the USD amount to recalculate without fetching.");
  } else if (button.id === "race") {
    const [slow, fast] = next();
    status("Starting a slow " + slow + " request…", true);
    request(slow, { delay: 1800 });
    await pause(300);
    status("Switching to " + fast + ". The " + slow + " request gets an abort signal.", true);
    request(fast, { delay: 300 });
    await pause(550);
    status(fast + " won. Waiting for the obsolete " + slow + " reply…", true);
    await pause(1150);
    status("Late " + slow + " ignored. All four should still show " + fast + ".");
  } else if (button.id === "fail") {
    const [currency] = next();
    status("Simulating a failed " + currency + " request…", true);
    request(currency, { fail: true });
    await pause(700);
    status("The request failed. Retry the same currency to recover.", false, true);
  } else if (button.id === "retry") {
    status("Retrying " + selected + "…", true);
    plan = {};
    for (const panel of panels) panel.retry();
    await pause(700);
    status(selected + " recovered. All four used one more request.");
  }
};

document.querySelectorAll("[data-source]").forEach(button => {
  button.onclick = () => {
    for (const tab of document.querySelectorAll("[data-source]")) {
      const active = tab === button;
      tab.setAttribute("aria-pressed", String(active));
      byId("source-" + tab.dataset.source).hidden = !active;
    }
  };
});
window.addEventListener("pagehide", event => {
  if (!event.persisted) for (const panel of panels) panel.dispose();
});
status("Loading the first quote…", true);
function ready() {
  if (!panels.every(panel => panel.select)) return setTimeout(ready, 30);
  byId("amount").disabled = false;
  status("Try a race, force an error, or change the amount.");
}
setTimeout(ready, 700);

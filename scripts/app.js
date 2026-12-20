import React from "react";
import { AppRegistry, Text } from "react-native";
import { createSignal } from "@solidjs/signals";
import { createResource, useSignal, useResource } from "@rajaniraiyn/react-solid-signals";

const count = createSignal(0);
const label = createResource(async () => String(count[0]()));
function Counter() {
  const [, set] = useSignal(count);
  return React.createElement(Text, { onPress: () => set(n => n + 1) }, useResource(label));
}
function App() {
  return React.createElement(React.Suspense, { fallback: null }, React.createElement(Counter));
}
AppRegistry.registerComponent("Counter", () => App);

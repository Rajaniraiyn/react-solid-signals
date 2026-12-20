import { createSignal, createMemo, refresh } from "@solidjs/signals";
import { useSignal, useSignalValue, useSignalSelector, createResource, useResource, useResourceState } from "@rajaniraiyn/react-solid-signals";
const state = createSignal({ id: 1 });
const [value, set] = useSignal(state);
set(prev => ({ id: prev.id + value.id }));
// @ts-expect-error invalid setter
set({ id: "x" });
const selected: number = useSignalSelector(state[0], s => s.id);
const doubled: number = useSignalValue(createMemo(() => state[0]().id * 2));
const resource = createResource(async () => ({ name: "Ada" }));
const name: string = useResource(resource).name;
const result = useResourceState(resource);
if (result.status === "success") result.value.name.toUpperCase();
const refreshed: Promise<{name: string}> = refresh(resource.read);
const stream = createResource(async function* () { yield 42; });
const next: number = useResource(stream);
const id: number = useSignal(createMemo(() => state[0]().id));
const first: { id: number } = useSignal(state[0]);

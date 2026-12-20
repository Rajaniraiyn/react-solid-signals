# React Solid Signals

[![CI](https://img.shields.io/github/actions/workflow/status/Rajaniraiyn/react-solid-signals/ci.yml?branch=main&label=CI)](https://github.com/Rajaniraiyn/react-solid-signals/actions/workflows/ci.yml)
[![npm status](https://img.shields.io/badge/npm-unpublished-lightgrey)](#install)
[![License](https://img.shields.io/github/license/Rajaniraiyn/react-solid-signals)](https://github.com/Rajaniraiyn/react-solid-signals/blob/main/LICENSE)

Use Solid 2 signals, stores and async resources in React 18 and 19.

[API](https://rajaniraiyn.dev/react-solid-signals/) · [Guide](https://github.com/Rajaniraiyn/react-solid-signals/blob/main/GUIDE.md) · [Live comparison](https://rajaniraiyn.dev/react-solid-signals/quotes/) · [Benchmarks](https://github.com/Rajaniraiyn/react-solid-signals/blob/main/PERFORMANCE.md)

## Install

Until the first npm release, build a tarball with Bun 1.5.0 in a clone of this repo.

```sh
bun install --frozen-lockfile
bun pm pack --filename react-solid-signals.tgz
```

In your React app, point Bun at the tarball.

```sh
bun add ../react-solid-signals/react-solid-signals.tgz @solidjs/signals@^2
```

Alternatively, npm can build directly from GitHub with Bun 1.5.0 on your PATH.

```sh
npm install git+https://github.com/Rajaniraiyn/react-solid-signals.git @solidjs/signals@^2
```

## Use a signal

```tsx
import { createSignal } from "@solidjs/signals";
import { useSignal } from "@rajaniraiyn/react-solid-signals";

const count = createSignal(0);

export function Counter() {
  const [value, set] = useSignal(count);
  return <button onClick={() => set(n => n + 1)}>{value}</button>;
}
```

Pass a getter to `useSignal` for read-only access. For async data, create a resource in a route or request owner. Read it with `useResource` under Suspense or `useResourceState` for inline loading and error UI. Dispose it when its owner ends.

## Agent skill

```sh
bunx --bun skills add Rajaniraiyn/react-solid-signals --skill react-solid-signals
```

The skill also ships in the tarball. Run `bunx --bun skills sync` to discover skills from installed dependencies.

[Skill instructions](https://github.com/Rajaniraiyn/react-solid-signals/blob/main/skills/react-solid-signals/SKILL.md) · [Contributing](https://github.com/Rajaniraiyn/react-solid-signals/blob/main/CONTRIBUTING.md) · [MIT](https://github.com/Rajaniraiyn/react-solid-signals/blob/main/LICENSE)

# Contributing

Use Bun 1.5.0, the same version as CI.

```sh
bun install --frozen-lockfile
bun run test
bun run test:types
bun run test:compat
bun run size
```

Run `bun run docs` to build the API reference and the offline example. Open
`docs/index.html` or `docs/quotes/index.html`.

Keep changes focused. Add a regression test for observable behavior and update
[the guide](GUIDE.md) and [agent skill](skills/react-solid-signals/SKILL.md)
when usage changes. For performance claims, include the workload, environment
and repeated measurements. See [the benchmarks](PERFORMANCE.md).

For a bug report, include a small reproduction, expected and actual behavior,
React and Solid versions, and whether it happens during SSR, hydration or an update.

## Test a local package

Run `bun pm pack --filename react-solid-signals.tgz` in this repo. From a
React app in a sibling directory, run the following command.

```sh
bun add ../react-solid-signals/react-solid-signals.tgz @solidjs/signals@^2
```

## Releases

Preview the files with `bun pm pack --dry-run`. For a future release, configure
npm trusted publishing for `Rajaniraiyn/react-solid-signals` and the workflow
`release.yml`, with permission to stage packages. A matching `vX.Y.Z` tag
runs checks and stages the tarball for npm approval. Pushing to main only
runs checks and deploys documentation.

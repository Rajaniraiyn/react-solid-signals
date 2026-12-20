# Contributing

Use Node.js 22.12+ and npm. CI runs Node 24.

```sh
npm ci
npm test
npm run test:types
npm run test:compat
npm run size
```

Run `npm run docs` to build the API reference and the offline example. Open
`docs/index.html` or `docs/quotes/index.html`.

Keep changes focused. Add a regression test for observable behavior and update
[the guide](GUIDE.md) and [agent skill](skills/react-solid-signals/SKILL.md)
when usage changes. For performance claims, include the workload, environment
and repeated measurements. See [the benchmarks](PERFORMANCE.md).

For a bug report, include a small reproduction, expected and actual behavior,
React and Solid versions, and whether it happens during SSR, hydration or an update.

## Releases

Preview the files with `npm pack --dry-run`. For a future release, configure
npm trusted publishing for `Rajaniraiyn/react-solid-signals` and the workflow
`release.yml`, with permission to stage packages. A matching `vX.Y.Z` tag
runs checks and stages the tarball for npm approval. Pushing to main only
runs checks and deploys documentation.

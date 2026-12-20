#!/bin/sh
set -eu
mkdir -p .fixtures
base=$(mktemp -d .fixtures/check.XXXXXXXX)
trap 'rm -rf "$base"' EXIT
archive=$(npm pack --pack-destination "$base" --silent | tail -1)
if [ "${1:-}" = native ]; then
  cp scripts/native.cjs scripts/app.js "$base"
  (
    cd "$base"
    echo '{"private":true}' > package.json
    echo 'module.exports = {presets: ["module:@react-native/babel-preset"]};' > babel.config.js
    npm install --no-audit --no-fund "./$archive" react-native@0.89.1 @react-native/metro-config@0.89.1 react@19.3.1 @solidjs/signals@2.0.6 metro@0.88.2 hermes-compiler@260318099.0.9
    node native.cjs
    test -s app.hbc
  )
  exit
fi
for version in 16.8.0 17 18.0.0 18 19; do
  mkdir "$base/react-$version"
  cp scripts/compat.mjs "$base/react-$version"
  (
    cd "$base/react-$version"
    echo '{"private":true,"type":"module"}' > package.json
    npm install --no-fund --no-audit "../$archive" "react@$version" "react-dom@$version" @solidjs/signals@2.0.6 happy-dom@21.0.4
    node compat.mjs
  )
done

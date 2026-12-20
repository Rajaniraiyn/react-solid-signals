#!/bin/sh
set -eu
mkdir -p .fixtures
base=$(mktemp -d .fixtures/check.XXXXXXXX)
trap 'rm -r "$base"' EXIT
archive=$(npm pack --pack-destination "$base" --silent | tail -1)

check() {
  echo "Testing React $1 and Solid signals $2"
  (
    cd "$base"
    echo '{"private":true,"type":"module"}' > package.json
    npm install --no-fund --no-audit --ignore-scripts "./$archive" "react@$1" "react-dom@$1" "@solidjs/signals@$2" happy-dom@21.0.4
    test -s node_modules/@rajaniraiyn/react-solid-signals/skills/react-solid-signals/SKILL.md
    node --conditions=react-server server.mjs
    node compat.mjs
    if [ "$1" = 19.2 ]; then node --test resume.test.js; fi
  )
}
cp scripts/compat.mjs scripts/server.mjs test/resume.test.js "$base"
# React 18 introduced native store subscriptions, 19 added use(), and
# 19.2 added Activity and resume. Exercise the current release as well.
check 18.0.0 2.0.0
check 19.0 2.0.6
check 19.2 2.0.6
check 19 2

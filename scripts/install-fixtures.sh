#!/bin/sh
set -eu
base=$(mktemp -d)
trap 'rm -r "$base"' EXIT
bun pm pack --filename "$base/package.tgz"

check() {
  echo "Testing React $1 and Solid signals $2"
  (
    mkdir "$base/$1"
    cp scripts/compat.mjs scripts/server.mjs test/resume.test.js "$base/$1"
    cd "$base/$1"
    echo '{"private":true,"type":"module"}' > package.json
    bun add --ignore-scripts ../package.tgz "react@$1" "react-dom@$1" "@solidjs/signals@$2" happy-dom@21.0.4
    test -s node_modules/@rajaniraiyn/react-solid-signals/skills/react-solid-signals/SKILL.md
    bun --conditions=react-server server.mjs
    bun compat.mjs
    if [ "$1" = 19.2 ]; then bun test resume.test.js; fi
  )
}
# React 18 introduced native store subscriptions, 19 added use(), and
# 19.2 added Activity and resume. Exercise the current release as well.
check 18.0.0 2.0.0
check 19.0 2.0.6
check 19.2 2.0.6
check 19 2

#!/bin/bash
# Everything a live deploy asks for: types, unit tests, the whole browser suite (about 7 minutes). Notes that this code has passed, where
# tools/deploy-live.sh looks for it. Only for committed work, so that what passed is what goes up. The exit code is the one of the tests.
# usage: tools/check.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
clean() { [ -z "$(git status --porcelain)" ] || { echo "commit or put away first:"; git status --short; exit 1; }; }
clean; id=$(tools/code-id.sh); notes="$(git rev-parse --path-format=absolute --git-common-dir)/passed"; log="$notes/last.log"; mkdir -p "$notes"
npx tsc
npx vitest run --reporter=dot
npx playwright test > "$log" 2>&1 || { grep -E '^  ✘ ' "$log" || tail -20 "$log"; echo "FAILED, all of it: $log"; exit 1; }
clean; [ "$(tools/code-id.sh)" = "$id" ] || { echo "the commit has changed meanwhile, nothing noted"; exit 1; }
tail -3 "$log" | tee "$notes/$id"; echo "passed: $id"

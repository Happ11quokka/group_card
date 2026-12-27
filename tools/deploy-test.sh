#!/bin/bash
# Puts a commit on the TEST address, never on the live one: the project is named by its id, and the files come out of git, so that
# neither a linked folder nor unfinished work can end up there.   usage: tools/deploy-test.sh [commit, default refs/heads/village]
set -euo pipefail
PROJECT=a9b0fc22-cbf5-48ee-8ef5-56b98fbcace7 ENVIRONMENT=be4ed972-4ba9-49b5-a9f9-785cb1399ed6 SERVICE=5f7e83f0-e18c-437c-b7f5-3ca6232d5e6a
URL=https://web-production-16617a05.up.railway.app
cd "$(git rev-parse --show-toplevel)"; commit=$(git rev-parse "${1:-refs/heads/village}"); folder=$(mktemp -d); trap 'rm -rf "$folder"' EXIT
git archive "$commit" | tar -x -C "$folder"
echo "VITE_SITE_URL=$URL" > "$folder/.env.production"        # pictures of shared links point to the test address
cd "$folder" && railway up --ci --project "$PROJECT" --environment "$ENVIRONMENT" --service "$SERVICE" -m "$(git -C "$OLDPWD" log -1 --format='%h %s' "$commit")"
node "$OLDPWD/tools/alive.mjs" "$URL"

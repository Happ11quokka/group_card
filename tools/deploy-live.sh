#!/bin/bash
# Puts a commit on the LIVE address, after the maker has said yes to it. Refuses code that tools/check.sh has not seen pass. The project is
# named by its id and the files come out of git, so that neither a linked folder nor unfinished work can end up there.
# usage: tools/deploy-live.sh [commit, default origin/main]        with --dry-run in front: all checks, no deploy
set -euo pipefail
PROJECT=410e1597-c4a1-440d-aee0-797b97e524a9 ENVIRONMENT=5b30a22f-ca86-42ce-bce0-6e85502ce1ff SERVICE=0c307c00-6816-4e15-8b8d-b550c148c5ca
URL=https://saehae-hanjul.up.railway.app
dry=; [ "${1:-}" = --dry-run ] && { dry=1; shift; }
cd "$(git rev-parse --show-toplevel)"; home=$PWD; commit=$(git rev-parse "${1:-origin/main}"); id=$(tools/code-id.sh "$commit")
[ -e "$(git rev-parse --path-format=absolute --git-common-dir)/passed/$id" ] || { echo "not deployed: this code has not passed. Check out ${commit:0:7} and run tools/check.sh"; exit 1; }
# names only, the values stay where they are
railway variable list --project $PROJECT --environment $ENVIRONMENT --service $SERVICE --json | node -e '
  const v = JSON.parse(require("fs").readFileSync(0, "utf8")), lacks = ["DATABASE_URL", "SECRET", "STORED_IN", "CONTACT", "ADMIN_PASSWORD"].filter(n => !v[n]);
  if (lacks.length) { console.error("not deployed: missing in Railway: " + lacks.join(", ")); process.exit(1); }'
folder=$(mktemp -d); trap 'rm -rf "$folder"' EXIT; git archive "$commit" | tar -x -C "$folder"
grep -qx "VITE_SITE_URL=$URL" "$folder/.env.production" || { echo "not deployed: .env.production names another address"; exit 1; }
[ -z "$dry" ] || { echo "would deploy $(git log -1 --format='%h %s' "$commit")"; exit 0; }
cd "$folder" && railway up --ci --project $PROJECT --environment $ENVIRONMENT --service $SERVICE -m "$(git -C "$home" log -1 --format='%h %s' "$commit")"
node "$home/tools/alive.mjs" "$URL"

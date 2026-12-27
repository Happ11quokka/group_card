#!/bin/bash
# The door of the opening as a film: from the closed to the open picture. Uploads both once, then generates and downloads one clip.
# usage: gen-intro.sh <key> <wide|tall> <model> <resolution> <seconds> <credit-ceiling>
# Pictures in raw/: kr-door.png and intro-closed-tall.png (first frame), intro-open-<shape>.png (last frame, made by tools/intro-stills.mjs).
# One at a time; if the service answers 20046 (risk control), stop and do not repeat.
cd "$(dirname "$0")" || exit 1
RAW="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)/assets-src/raw"; JOBS="$RAW/../jobs"; mkdir -p "$JOBS"
key=$1 shape=$2 model=$3 res=$4 sec=$5 cap=$6 P=$(cat canvas-id.txt)
[ -e "$RAW/$key.mp4" ] && { echo "$key exists already, choose a new key"; exit 1; }
[ "$shape" = wide ] && first=kr-door ratio=16:9 || { first=intro-closed-tall; ratio=9:16; }
upload() { local f="$JOBS/up-$1.json"; [ -s "$f" ] || dreamina-canvas-global resource upload --project-id "$P" --file "$RAW/$1.png" --name "$1" --non-interactive --format json > "$f"; jq -r '[..|objects|.resourceId? // empty]|unique|.[0] // empty' "$f"; }
a=$(upload $first) b=$(upload "intro-open-$shape"); [ -z "$a" ] || [ -z "$b" ] && { echo "upload failed"; cat "$JOBS/up-$first.json" "$JOBS/up-intro-open-$shape.json"; exit 1; }
dreamina-canvas-global node create video --project-id "$P" --mode first_last_frame --model "$model" --ratio $ratio --resolution "$res" --duration "$sec" \
  --ref "res:$a" --ref "res:$b" --count 1 --title "$key" --prompt "$(cat prompts/intro/door-opens.txt)" --run --wait --timeout 25m \
  --credit-ceiling "$cap" --non-interactive --format json > "$JOBS/$key.json" 2> "$JOBS/$key.err"
rid=$(jq -r '.data.submission.resources[]?|select(.state=="succeeded").resourceId' "$JOBS/$key.json" | head -1)
[ -z "$rid" ] && { echo "$key FAILED"; cat "$JOBS/$key.json" "$JOBS/$key.err" | head -c 900; exit 1; }
dreamina-canvas-global resource download "$rid" --project-id "$P" --output "$RAW/$key.mp4" --format json > "$JOBS/$key.dl.json" 2>&1 \
  && echo "$key OK $rid, quote $(jq -r '.data.quote.maxCredits' "$JOBS/$key.json")" || { echo "$key DOWNLOAD FAILED (resource $rid)"; exit 1; }

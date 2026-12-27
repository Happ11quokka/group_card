#!/bin/bash
# Generate one image on the shared Dreamina canvas and download it.
# usage: gen.sh <key> <model> <ratio> <resolution> <credit-ceiling> <file under prompts/> [extra node-create flags...]
# Originals always land in the MAIN checkout's assets-src/raw (git-ignored), also when run from a worktree.
cd "$(dirname "$0")" || exit 1
RAW="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)/assets-src/raw"; JOBS="$RAW/../jobs"; mkdir -p "$RAW" "$JOBS"
key=$1 model=$2 ratio=$3 res=$4 cap=$5 pf=$6; shift 6
P=$(cat canvas-id.txt)
mode=t2i; for a in "$@"; do [ "$a" = "--ref" ] && mode=i2i; done
[ -e "$RAW/$key.png" ] && { echo "$key exists already, choose a new key"; exit 1; }
dreamina-canvas-global node create image --project-id "$P" --mode $mode --model "$model" --ratio "$ratio" --resolution "$res" \
  --count 1 --title "$key" --prompt "$(cat "prompts/$pf")" --run --wait --credit-ceiling "$cap" --non-interactive --format json "$@" > "$JOBS/$key.json" 2> "$JOBS/$key.err"
rid=$(jq -r '[..|objects|.resourceId? // empty]|unique|.[0] // empty' "$JOBS/$key.json")
[ -z "$rid" ] && { echo "$key FAILED"; jq -c '{error,creditConfirmation}' "$JOBS/$key.json"; exit 1; }
dreamina-canvas-global resource download "$rid" --project-id "$P" --output "$RAW/$key.png" --format json > "$JOBS/$key.dl.json" 2>&1 \
  && echo "$key OK $rid $RAW/$key.png" || { echo "$key DOWNLOAD FAILED (resource $rid)"; tail -c 600 "$JOBS/$key.dl.json"; exit 1; }

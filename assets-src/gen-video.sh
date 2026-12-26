#!/bin/bash
# Animate a painting on the shared Dreamina canvas: the picture is both the first and the last frame. Downloads the clip.
# usage: gen-video.sh <key> <model> <resolution> <seconds> <credit-ceiling> <file under prompts/> <key of the painting>
# The canvas refuses the same reference twice, so the painting is named once as resource (first frame) and once as node (last frame).
# Like gen.sh, the original lands in the MAIN checkout's assets-src/raw (git-ignored). Resume a lost wait with `operation wait`, never run it twice.
cd "$(dirname "$0")" || exit 1
RAW="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)/assets-src/raw"; JOBS="$RAW/../jobs"; mkdir -p "$RAW" "$JOBS"
key=$1 model=$2 res=$3 sec=$4 cap=$5 pf=$6 still=$JOBS/$7.json
P=$(cat canvas-id.txt)
rid0=$(jq -r '[..|objects|.resourceId? // empty]|unique|.[0] // empty' "$still") node=$(jq -r .data.node.nodeId "$still")
[ -z "$rid0" ] && { echo "$7: no resource id in $still"; exit 1; }
[ -e "$RAW/$key.mp4" ] && { echo "$key exists already, choose a new key"; exit 1; }
dreamina-canvas-global node create video --project-id "$P" --mode first_last_frame --model "$model" --ratio 9:16 --resolution "$res" --duration "$sec" \
  --ref "res:$rid0" --ref "node:$node" --count 1 --title "$key" --prompt "$(cat "prompts/$pf")" --run --wait --timeout 25m \
  --credit-ceiling "$cap" --non-interactive --format json > "$JOBS/$key.json" 2> "$JOBS/$key.err"
rid=$(jq -r '.data.submission.resources[]?|select(.state=="succeeded").resourceId' "$JOBS/$key.json" | head -1)
[ -z "$rid" ] && { echo "$key FAILED"; jq -c '{error,creditConfirmation}' "$JOBS/$key.json"; exit 1; }
dreamina-canvas-global resource download "$rid" --project-id "$P" --output "$RAW/$key.mp4" --format json > "$JOBS/$key.dl.json" 2>&1 \
  && echo "$key OK $rid $RAW/$key.mp4" || { echo "$key DOWNLOAD FAILED (resource $rid)"; tail -c 600 "$JOBS/$key.dl.json"; exit 1; }

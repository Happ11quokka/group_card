#!/bin/bash
# Generate one sound with dreamina-novel (its own canvas "saehae-hanjul sound") and download it.
# usage: gen-sound.sh <key> <file under prompts/sound/>
# seedaudio_1.5 makes effects (1 to 3 credits) and music (35 for 90 s; the prompt says how long). The CLI lists elevenlabs_music, but
# refuses to run it ("audio model has no canvas protocol adapter", seen 2026-12-26).
# Originals land in the MAIN checkout's assets-src/raw/sound (git-ignored). The receipt in jobs/ has thread and run id:
# resume a lost wait with `dreamina-novel query-result`, never run it twice.
cd "$(dirname "$0")" || exit 1
MAIN="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)"; RAW=$MAIN/assets-src/raw/sound; JOBS=$MAIN/assets-src/jobs; mkdir -p "$RAW" "$JOBS"
key=$1 pf=prompts/sound/$2
ls "$RAW/$key".* >/dev/null 2>&1 && { echo "$key exists already, choose a new key"; exit 1; }
p='{"output_format":"wav","sample_rate":"48000"}'
dreamina-novel generate-audio --project-id "$(cat sound-canvas-id.txt)" --model seedaudio_1.5 --prompt "$(cat "$pf")" --parameters "$p" --wait 240 --out "$RAW/$key" -j > "$JOBS/s14-$key.json" 2> "$JOBS/s14-$key.err"
jq -r --arg k "$key" '"\($k) \(.data.status) \(.data.credits.deducted) credits \(.data.audios[0].output_path // .error // .data.error_message)"' "$JOBS/s14-$key.json"

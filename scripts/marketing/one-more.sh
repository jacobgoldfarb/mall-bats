#!/usr/bin/env bash
# Run alongside the local Vite server. Set GAME_URL if it isn't on port 5190.
set -euo pipefail
cd "$(dirname "$0")/../.."
base=marketing/Mall-Bats-Room-for-One-More
frames=marketing/frames/one-more
audio=marketing/build/room/score.wav
title="Mall Bats — Room for One More?"
cut=one-more
if [[ ${1:-} == --steam ]]; then
  shift
  cut=one-more-steam
  title="Mall Bats — Gameplay Trailer"
  base=release/steam/video/Mall-Bats-Steam
  frames=marketing/build/steam-frames
  mkdir -p "$(dirname "$base")"
fi

case "${1:-}" in
  "")
    mkdir -p "$(dirname "$audio")"
    node scripts/marketing/capture.mjs --cut one-more --audio "$audio" --port 9462
    node scripts/marketing/capture.mjs --cut "$cut" --out "$frames" --port 9460
    ;;
  --encode-only) ;;
  *) echo "Usage: $0 [--steam] [--encode-only]" >&2; exit 1 ;;
esac

# 88 beats at 18 frames per beat. Refuse to publish a partial capture.
for ((frame = 0; frame < 1584; frame++)); do
  printf -v path '%s/%05d.png' "$frames" "$frame"
  [[ -s "$path" ]] || { echo "Missing $path" >&2; exit 1; }
done
[[ -s "$audio" ]] || { echo "Missing $audio" >&2; exit 1; }
encode() {
  local output="$1" size="$2" quality="$3" bitrate="$4"
  shift 4
  ffmpeg -hide_banner -nostdin -loglevel error -y \
    -framerate 30 -i "$frames/%05d.png" -i "$audio" \
    -vf "scale=$size:flags=lanczos:out_color_matrix=bt709,format=yuv420p" \
    -c:v libx264 -preset medium -crf "$quality" -tune animation "$@" \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
    -af 'volume=6dB,aresample=96000,alimiter=limit=0.79:attack=5:release=70:level=disabled:latency=1,aresample=48000' \
    -c:a aac -b:a "$bitrate" -ar 48000 -movflags +faststart -shortest \
    -metadata title="$title" "$output"
}
encode "$base.mp4" 1920:1080 17 256k
if [[ $cut == one-more-steam ]]; then
  cp "$frames/01314.png" "$(dirname "$base")/Poster.png"
  exit 0
fi
encode "$base-720p.mp4" 1280:720 22 160k -maxrate 3400k -bufsize 6000k
cp "$frames/01512.png" "$base.png"

#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

FRAMES=marketing/frames
WAV=marketing/build/trailer.wav
mkdir -p marketing/gifs marketing/stills

encode() {
  local frames=$1 out=$2 scale=$3 crf=$4
  ffmpeg -hide_banner -loglevel error -y -framerate 30 -i "$frames/%05d.png" -i "$WAV" \
    -vf "scale=$scale:flags=lanczos" -c:v libx264 -preset slow -crf "$crf" -tune animation -pix_fmt yuv420p \
    -af "volume=3.5dB,alimiter=limit=0.82:attack=2:release=60:level=disabled" -c:a aac -b:a 192k -ar 48000 \
    -movflags +faststart -shortest "$out"
  echo "wrote $out ($(du -h "$out" | cut -f1))"
}

gif() {
  local frames=$1 from=$2 to=$3 out=$4 width=${5:-480}
  local start count
  start=$(printf '%.0f' "$(echo "$from * 30" | bc)")
  count=$(printf '%.0f' "$(echo "($to - $from) * 30" | bc)")
  ffmpeg -hide_banner -loglevel error -y -framerate 30 -start_number "$start" -i "$frames/%05d.png" -frames:v "$count" \
    -vf "fps=15,scale=${width}:-1:flags=area,split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" \
    -loop 0 "$out"
  echo "wrote $out ($(du -h "$out" | cut -f1))"
}

still() {
  cp "$1/$(printf '%05d' "$(printf '%.0f' "$(echo "$2 * 30" | bc)")").png" "$3"
}

encode $FRAMES/trailer marketing/trailer.mp4 1920:1080 23
encode $FRAMES/trailer marketing/trailer-720p.mp4 1280:720 22
encode $FRAMES/vertical marketing/trailer-vertical.mp4 1080:1920 20
[[ ${1:-} == videos ]] && exit 0

T=$FRAMES/trailer
C=$FRAMES/trailer-clean
gif $T 18.77 22.20 marketing/gifs/above-the-food-court.gif
gif $T 37.63 42.77 marketing/gifs/it-was-raccoons.gif
gif $C 10.20 13.63 marketing/gifs/kingdom-reveal.gif 540
gif $C 13.63 18.77 marketing/gifs/build.gif 420
gif $C 22.20 25.63 marketing/gifs/mall-vs-ceiling.gif
gif $C 32.49 37.63 marketing/gifs/chase.gif
gif $C 43.20 44.49 marketing/gifs/hot-dog.gif
gif $C 61.40 64.00 marketing/gifs/frozen.gif
gif $FRAMES/cutaway-clean 0 3.5 marketing/gifs/cutaway.gif 480

still $C 1.40 marketing/stills/01-friday-afternoon.png
still $C 13.40 marketing/stills/02-the-kingdom.png
still $C 20.30 marketing/stills/03-friday-food-court.png
still $C 21.90 marketing/stills/04-above-the-food-court.png
still $C 23.60 marketing/stills/05-rumpus-room.png
still $C 26.40 marketing/stills/06-fountain-fishing.png
still $C 33.30 marketing/stills/07-spotted.png
still $C 38.90 marketing/stills/08-inspection.png
still $C 43.90 marketing/stills/09-hot-dog.png
still $C 46.80 marketing/stills/10-bandit.png
still $C 62.40 marketing/stills/11-did-that-ceiling-just-creak.png
still $FRAMES/cutaway-clean 3.00 marketing/stills/12-cutaway.png
echo "wrote stills"

#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p marketing/store

poster() {
  node scripts/marketing/capture.mjs --poster "$1" --w "$2" --h "$3" --out "marketing/store/$4.png" --port 9350 2>&1 | grep -v '\[vite\]'
}

poster hero 3840 1240 library-hero
poster hero-night 1438 810 page-background
poster wide 920 430 header-capsule
poster wide 462 174 small-capsule
poster wide 1232 706 main-capsule
poster tall 748 896 vertical-capsule
poster tall 600 900 library-capsule
poster logo 1280 720 library-logo
poster wide 1500 500 twitter-header
cp art/itch-cover.png marketing/store/itch-cover.png
cp art/itch-cover.png marketing/store/social-card.png
cp art/itch-cover.png public/og.png

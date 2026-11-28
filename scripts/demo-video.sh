#!/bin/sh
# Turns the recorded intro (test-results/…/video.webm) into docs/demo/forge-intro.mp4 (H.264,
# plays everywhere, including phones and GitHub).
set -e
src=$(ls -t test-results/demo-*/video.webm | head -1)
mkdir -p docs/demo
ffmpeg -y -loglevel error -i "$src" -vf "fps=30,scale=780:-2" -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -movflags +faststart docs/demo/forge-intro.mp4
echo "docs/demo/forge-intro.mp4"

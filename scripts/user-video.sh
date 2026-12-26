#!/bin/sh
# Turns the recorded first-day video (test-results/…/video.webm) into docs/demo/forge-first-day.mp4.
set -e
src=$(ls -t test-results/user-video-*/video.webm | head -1)
mkdir -p docs/demo
ffmpeg -y -loglevel error -i "$src" -vf "fps=30,scale=780:-2" -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -movflags +faststart docs/demo/forge-first-day.mp4
echo "docs/demo/forge-first-day.mp4"

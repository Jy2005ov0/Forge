#!/bin/sh
# Turns the recorded intro (test-results/demo-frames, 3x phone frames recorded in slow motion with timestamps) into
# docs/demo/forge-intro.mp4: a full-screen 1170x2532 60 fps phone video (H.264, plays everywhere, including
# phones and GitHub), the app filling the whole frame.
set -e
F=test-results/demo-frames
mkdir -p docs/demo

# The list of frames, each shown until the next one arrived.
node -e '
const fs = require("fs");
const [dir] = process.argv.slice(1);
const t = JSON.parse(fs.readFileSync(dir + "/stamps.json", "utf8"));
// Recorded at SLOW of real speed; played back at normal speed.
const SLOW = 0.15;
let out = "ffconcat version 1.0\n";
t.forEach((s, i) => {
  const d = i + 1 < t.length ? Math.max(0.001, (t[i + 1] - s) * SLOW) : 1;
  out += `file ${String(i).padStart(6, "0")}.jpg\nduration ${d.toFixed(4)}\n`;
});
out += `file ${String(t.length - 1).padStart(6, "0")}.jpg\n`;
fs.writeFileSync(dir + "/list.txt", out);
' "$F"

# Full screen: every frame is the whole phone screen at 3x, nothing around it.
ffmpeg -y -loglevel error -f concat -safe 0 -i "$F/list.txt" \
  -vf "fps=60,scale=1170:2532:flags=lanczos,format=yuv420p" -c:v libx264 -preset slow -crf 20 -tune animation -movflags +faststart docs/demo/forge-intro.mp4
echo "docs/demo/forge-intro.mp4"

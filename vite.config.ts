import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The camera coach's pose model runs on the phone with MediaPipe's WebAssembly engine. The engine
// files come from the npm package and are copied next to the model in public/pose (not committed).
const POSE_WASM = ["vision_wasm_internal.js", "vision_wasm_internal.wasm"];
mkdirSync("public/pose", { recursive: true });
for (const f of POSE_WASM) {
  const from = `node_modules/@mediapipe/tasks-vision/wasm/${f}`;
  const to = `public/pose/${f}`;
  if (existsSync(from) && (!existsSync(to) || statSync(to).size !== statSync(from).size)) copyFileSync(from, to);
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
  },
});

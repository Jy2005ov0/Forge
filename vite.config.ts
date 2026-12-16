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
  build: {
    rolldownOptions: {
      output: {
        // The first screen needs the food and exercise lists, so they can't wait to load; split
        // into a few files instead of one 1.6 MB one, they download side by side, and an app
        // update that only changes screens leaves the (cached) data files alone.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: "vendor", test: /node_modules[\\/](motion|motion-dom|motion-utils|framer-motion|lucide-react|@capacitor)/, priority: 20 },
            { name: "foods-more", test: /src[\\/]data[\\/]moreFoods3\.ts$/, priority: 11 },
            { name: "foods", test: /src[\\/]data[\\/](foods|moreFoods\w*|moreDishes|worldFoods|dishes\w*)\.(ts|json)$/, priority: 10 },
            { name: "exercises", test: /src[\\/]data[\\/](openExercises|moreExercises\w*|exerciseVariants|exercises\w*)\.(ts|json)$/, priority: 10 },
          ],
        },
      },
    },
  },
});

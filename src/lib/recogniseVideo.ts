// Works out which exercise a video shows, on the phone, with the camera coach's pose model.
import { detect, loadPose } from "./pose";
import { features, voteMove, type Features, type Frame, type MoveId } from "./poseRecog";

const FPS = 6;
/** Only the first 20 seconds are looked at: enough to see a few reps, quick on a phone. */
const MAX_SECONDS = 20;

function seek(v: HTMLVideoElement, t: number) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => done(new Error("seek timeout")), 5000);
    const done = (err?: Error) => {
      clearTimeout(timer);
      v.removeEventListener("seeked", ok);
      v.removeEventListener("error", bad);
      if (err) reject(err);
      else resolve();
    };
    const ok = () => done();
    const bad = () => done(new Error("video error"));
    v.addEventListener("seeked", ok);
    v.addEventListener("error", bad);
    v.currentTime = t;
  });
}

/**
 * The exercise in this clip, or null if it isn't one the coach knows (or no one is in view).
 * `onProgress` gets 0–1; `signal` stops it early (then it returns null).
 */
export async function recogniseVideo(blob: Blob, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<MoveId | null> {
  // Tests feed body landmarks instead of running the model.
  const fake = (globalThis as { __forgePoseFrames?: Frame[] }).__forgePoseFrames;
  if (fake) {
    onProgress?.(1);
    return voteMove(fake.map((f) => features(f)), 30);
  }
  const model = await loadPose();
  const url = URL.createObjectURL(blob);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      v.onloadeddata = () => resolve();
      v.onerror = () => reject(new Error("video error"));
      setTimeout(() => reject(new Error("load timeout")), 15000);
    });
    const duration = Number.isFinite(v.duration) ? Math.min(v.duration, MAX_SECONDS) : MAX_SECONDS;
    const aspect = v.videoWidth / (v.videoHeight || 1);
    const frames: (Features | null)[] = [];
    const total = Math.max(1, Math.floor(duration * FPS));
    for (let i = 0; i < total; i++) {
      if (signal?.aborted) return null;
      try {
        await seek(v, i / FPS);
      } catch {
        break;
      }
      const f = detect(model, v, performance.now());
      frames.push(f ? features(f, aspect) : null);
      onProgress?.((i + 1) / total);
      // Let the screen update between frames.
      await new Promise((r) => setTimeout(r, 0));
    }
    return voteMove(frames, FPS);
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}

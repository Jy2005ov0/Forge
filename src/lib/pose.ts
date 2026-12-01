import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Frame } from "./poseRecog";

// The pose model (MediaPipe Pose Landmarker, "lite": about 6 MB) and its WebAssembly engine ship
// inside the app, so the camera coach works offline and nothing leaves the phone.

let loading: Promise<PoseLandmarker> | null = null;

export function loadPose(): Promise<PoseLandmarker> {
  loading ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const base = new URL("pose/", document.baseURI).href.replace(/\/$/, "");
    const fileset = await FilesetResolver.forVisionTasks(base);
    const options = (delegate: "GPU" | "CPU") => ({
      baseOptions: { modelAssetPath: `${base}/pose_landmarker_lite.task`, delegate },
      runningMode: "VIDEO" as const,
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    try {
      return await PoseLandmarker.createFromOptions(fileset, options("GPU"));
    } catch {
      return await PoseLandmarker.createFromOptions(fileset, options("CPU"));
    }
  })().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

/** The body in a video frame, or null if no one is in view. */
export function detect(model: PoseLandmarker, video: HTMLVideoElement, at: number): Frame | null {
  const r = model.detectForVideo(video, at);
  return r.landmarks?.[0] ?? null;
}

// Lines between landmarks for drawing the skeleton.
export const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];

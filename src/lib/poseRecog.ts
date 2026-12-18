// Recognising an exercise, counting reps and spotting form problems from body landmarks.
// The landmarks come from the on-device pose model (MediaPipe Pose: 33 points, x and y from 0 to 1
// across the picture). Nothing here needs a server; it's plain geometry over the last few seconds.

export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}
export type Frame = Landmark[];

// MediaPipe Pose landmark numbers.
export const P = { nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnk: 27, rAnk: 28 } as const;

export type MoveId = "squat" | "lunge" | "pushup" | "plank" | "situp" | "bridge" | "curl" | "press" | "lateral" | "jack" | "deadlift";

export interface Move {
  id: MoveId;
  /** The exercise's name in the library (first one that exists is used). */
  names: string[];
  label: string;
  /** Held for time rather than counted in reps. */
  hold?: boolean;
}

export const MOVES: Move[] = [
  { id: "squat", names: ["Bodyweight squat", "Goblet squat"], label: "Squat" },
  { id: "lunge", names: ["Reverse lunge", "Walking lunge"], label: "Lunge" },
  { id: "pushup", names: ["Push-up"], label: "Push-up" },
  { id: "plank", names: ["Plank"], label: "Plank", hold: true },
  { id: "situp", names: ["Sit-up", "Crunch"], label: "Sit-up" },
  { id: "bridge", names: ["Glute bridge"], label: "Glute bridge" },
  { id: "curl", names: ["Dumbbell curl"], label: "Bicep curl" },
  { id: "press", names: ["Seated dumbbell shoulder press", "Overhead press (barbell)"], label: "Shoulder press" },
  { id: "lateral", names: ["Dumbbell lateral raise"], label: "Lateral raise" },
  { id: "jack", names: ["Jumping jacks"], label: "Jumping jacks" },
  { id: "deadlift", names: ["Romanian deadlift", "Deadlift"], label: "Deadlift" },
];
export const MOVE = Object.fromEntries(MOVES.map((m) => [m.id, m])) as Record<MoveId, Move>;

/** Angle ABC in degrees (0–180), with x stretched to the picture's shape. */
export function angle(a: Landmark, b: Landmark, c: Landmark, aspect = 1): number {
  const v1x = (a.x - b.x) * aspect;
  const v1y = a.y - b.y;
  const v2x = (c.x - b.x) * aspect;
  const v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!d) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d))) * 180) / Math.PI;
}
const mid = (a: Landmark, b: Landmark): Landmark => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const seen = (l: Landmark | undefined) => !!l && (l.visibility ?? 1) > 0.4;

export interface Features {
  knee: number; // the more bent knee
  kneeGap: number; // difference between the knees
  hip: number; // shoulder–hip–knee, the more bent side
  elbow: number; // the more bent elbow
  abduct: number; // hip–shoulder–elbow (arm raised to the side)
  line: number; // shoulder–hip–ankle (a straight body is 180)
  tilt: number; // torso from upright: 0 standing, 90 lying
  wristUp: number; // how far the wrists are above the shoulders, in shoulder widths
  feetApart: number; // ankle distance in shoulder widths
}

/** Joint angles and positions for one frame, or null when the body isn't in view. */
export function features(f: Frame, aspect = 1): Features | null {
  const need = [P.lSh, P.rSh, P.lHip, P.rHip];
  if (!need.every((i) => seen(f[i]))) return null;
  // Use the side the camera sees best for each limb.
  const side = (l: number, r: number) => ((f[l].visibility ?? 1) >= (f[r].visibility ?? 1) ? "l" : "r");
  const legs = seen(f[P.lKnee]) || seen(f[P.rKnee]);
  const ankles = seen(f[P.lAnk]) || seen(f[P.rAnk]);
  const kneeL = legs && ankles ? angle(f[P.lHip], f[P.lKnee], f[P.lAnk], aspect) : 180;
  const kneeR = legs && ankles ? angle(f[P.rHip], f[P.rKnee], f[P.rAnk], aspect) : 180;
  const elbowL = angle(f[P.lSh], f[P.lEl], f[P.lWr], aspect);
  const elbowR = angle(f[P.rSh], f[P.rEl], f[P.rWr], aspect);
  const hipL = legs ? angle(f[P.lSh], f[P.lHip], f[P.lKnee], aspect) : 180;
  const hipR = legs ? angle(f[P.rSh], f[P.rHip], f[P.rKnee], aspect) : 180;
  const sh = mid(f[P.lSh], f[P.rSh]);
  const hp = mid(f[P.lHip], f[P.rHip]);
  const tilt = (Math.atan2(Math.abs((sh.x - hp.x) * aspect), Math.abs(sh.y - hp.y)) * 180) / Math.PI;
  const s = side(P.lAnk, P.rAnk);
  const line = ankles ? angle(s === "l" ? f[P.lSh] : f[P.rSh], s === "l" ? f[P.lHip] : f[P.rHip], s === "l" ? f[P.lAnk] : f[P.rAnk], aspect) : 180;
  const shoulderW = Math.max(0.04, Math.hypot((f[P.lSh].x - f[P.rSh].x) * aspect, f[P.lSh].y - f[P.rSh].y));
  return {
    knee: Math.min(kneeL, kneeR),
    kneeGap: Math.abs(kneeL - kneeR),
    hip: Math.min(hipL, hipR),
    elbow: Math.min(elbowL, elbowR),
    abduct: Math.max(angle(f[P.lHip], f[P.lSh], f[P.lEl], aspect), angle(f[P.rHip], f[P.rSh], f[P.rEl], aspect)),
    line,
    tilt,
    wristUp: (sh.y - Math.min(f[P.lWr].y, f[P.rWr].y)) / shoulderW,
    feetApart: ankles ? Math.abs(f[P.lAnk].x - f[P.rAnk].x) * aspect / shoulderW : 1,
  };
}

const pct = (v: number[], p: number) => {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))];
};
/** How far a value moves over the window (ignoring the odd bad frame). */
const rom = (v: number[]) => pct(v, 0.9) - pct(v, 0.1);

/** Which exercise the last few seconds look like, or null if it's not clear yet. */
export function classify(window: Features[]): MoveId | null {
  if (window.length < 15) return null;
  const k = (key: keyof Features) => window.map((f) => f[key]);
  const tilt = pct(k("tilt"), 0.5);
  const lying = tilt > 55;
  if (lying) {
    if (rom(k("elbow")) > 35 && pct(k("line"), 0.5) > 145) return "pushup";
    if (rom(k("tilt")) > 25 && pct(k("knee"), 0.5) < 130) return "situp";
    if (rom(k("hip")) > 25 && pct(k("knee"), 0.5) < 130) return "bridge";
    if (rom(k("elbow")) < 15 && rom(k("hip")) < 15 && pct(k("line"), 0.5) > 140) return "plank";
    return null;
  }
  if (rom(k("feetApart")) > 0.6 && rom(k("wristUp")) > 1.2) return "jack";
  if (rom(k("knee")) > 40) return pct(k("kneeGap"), 0.8) > 35 ? "lunge" : "squat";
  if (rom(k("hip")) > 35 && rom(k("knee")) < 30 && rom(k("tilt")) > 25) return "deadlift";
  if (rom(k("elbow")) > 45) return pct(k("wristUp"), 0.8) > 0.5 ? "press" : "curl";
  if (rom(k("abduct")) > 35 && pct(k("elbow"), 0.5) > 130) return "lateral";
  return null;
}

/** The value each move goes down and up on, and the smallest movement that counts as a rep. */
const SIGNAL: Record<Exclude<MoveId, "plank">, { of: (f: Features) => number; min: number }> = {
  squat: { of: (f) => f.knee, min: 35 },
  lunge: { of: (f) => f.knee, min: 35 },
  pushup: { of: (f) => f.elbow, min: 30 },
  // Each signal is highest at the move's resting position: standing, lying back, arms down.
  situp: { of: (f) => f.tilt, min: 20 },
  bridge: { of: (f) => -f.hip, min: 20 },
  curl: { of: (f) => f.elbow, min: 45 },
  press: { of: (f) => -f.wristUp, min: 0.8 },
  lateral: { of: (f) => -f.abduct, min: 35 },
  jack: { of: (f) => -f.feetApart, min: 0.5 },
  deadlift: { of: (f) => f.hip, min: 35 },
};

export interface CoachState {
  move: MoveId | null;
  /** Locked by the person (not auto-detected). */
  locked: boolean;
  reps: number;
  /** Seconds held (plank). */
  held: number;
  phase: "top" | "bottom";
  lo: number;
  hi: number;
  /** Values over the current rep, for the form check at the bottom. */
  rep: Features[];
  tip: string | null;
  /** Form problems seen, by tip, for the summary. */
  tips: Record<string, number>;
  window: Features[];
  lastAt: number;
}

export const newCoach = (move: MoveId | null = null): CoachState => ({ move, locked: !!move, reps: 0, held: 0, phase: "top", lo: Infinity, hi: -Infinity, rep: [], tip: null, tips: {}, window: [], lastAt: 0 });

/** Form advice for a finished rep (or the plank so far), or null if it looked good. */
export function formTip(move: MoveId, rep: Features[]): string | null {
  if (!rep.length) return null;
  const min = (k: keyof Features) => Math.min(...rep.map((f) => f[k]));
  const max = (k: keyof Features) => Math.max(...rep.map((f) => f[k]));
  switch (move) {
    case "squat":
      if (min("knee") > 105) return "Go a little deeper: hips down to knee height.";
      if (max("tilt") > 50) return "Keep your chest up.";
      return null;
    case "lunge":
      return min("knee") > 110 ? "Bend deeper: back knee close to the floor." : null;
    case "pushup":
      if (min("line") < 150) return "Keep your hips in line with your shoulders.";
      if (min("elbow") > 110) return "Lower your chest further.";
      return null;
    case "plank":
      return min("line") < 155 ? "Hips are sagging: squeeze your glutes." : null;
    case "curl":
      return max("abduct") - min("abduct") > 30 || max("tilt") > 20 ? "Keep your elbows by your sides; don't swing." : null;
    case "press":
      return max("wristUp") < 1.2 ? "Press all the way up." : null;
    case "lateral":
      return max("abduct") > 115 ? "Stop at shoulder height." : null;
    case "deadlift":
      return min("line") < 120 && max("tilt") > 80 ? "Keep your back flat and hips back." : null;
    default:
      return null;
  }
}

/**
 * Feed one frame (at `at` ms). Works out the move if it isn't known, then counts a rep each time
 * the movement goes from its resting end past the far third of its range and back.
 */
export function step(s: CoachState, f: Features | null, at: number): CoachState {
  if (!f) return { ...s, lastAt: at };
  const window = [...s.window, f].slice(-75);
  if (!s.locked) {
    const guess = classify(window);
    if (guess && guess !== s.move) {
      // A new move: start counting again, replaying the last few seconds so the first rep counts.
      let ns: CoachState = { ...newCoach(), move: guess };
      for (const wf of window) ns = count(ns, wf, at);
      return { ...ns, window, tips: {}, tip: null, lastAt: at };
    }
    if (!s.move) return { ...s, window, lastAt: at };
  }
  return { ...count(s, f, at), window };
}

function count(s: CoachState, f: Features, at: number): CoachState {
  const move = s.move!;
  const dt = s.lastAt ? Math.min(0.5, Math.max(0, (at - s.lastAt) / 1000)) : 0;
  if (move === "plank") {
    const holding = f.tilt > 55 && f.line > 140;
    const rep = [...s.rep, f].slice(-60);
    const tip = formTip("plank", rep.slice(-15));
    const tips = tip && tip !== s.tip ? { ...s.tips, [tip]: (s.tips[tip] ?? 0) + 1 } : s.tips;
    return { ...s, held: holding ? s.held + dt : s.held, rep, tip, tips, lastAt: at };
  }
  const sig = SIGNAL[move];
  const v = sig.of(f);
  const lo = Math.min(s.lo, v);
  const hi = Math.max(s.hi, v);
  const range = hi - lo;
  let { phase, reps, tip, tips } = s;
  let rep = [...s.rep, f];
  if (range >= sig.min) {
    if (phase === "top" && v < lo + range / 3) phase = "bottom";
    else if (phase === "bottom" && v > hi - range / 3) {
      phase = "top";
      reps += 1;
      tip = formTip(move, rep);
      if (tip) tips = { ...tips, [tip]: (tips[tip] ?? 0) + 1 };
      rep = [];
    }
  }
  return { ...s, lo, hi, phase, reps, tip, tips, rep: rep.slice(-120), lastAt: at };
}

/**
 * The exercise a whole clip shows: each few seconds is classified on its own, and the move that
 * most of them agree on wins. Null if the clip is too short or nothing clear stands out.
 */
export function voteMove(frames: (Features | null)[], fps: number): MoveId | null {
  const ok = frames.filter((f): f is Features => !!f);
  const size = Math.max(15, Math.round(fps * 3));
  if (ok.length < size) return null;
  const stride = Math.max(1, Math.round(size / 6));
  const votes = new Map<MoveId, number>();
  let windows = 0;
  for (let i = 0; i + size <= ok.length; i += stride) {
    windows++;
    const m = classify(ok.slice(i, i + size));
    if (m) votes.set(m, (votes.get(m) ?? 0) + 1);
  }
  const [best, n] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return best && n >= Math.max(2, windows * 0.4) ? best : null;
}

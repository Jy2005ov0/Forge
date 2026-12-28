// Treadmill walks and runs: calories from speed, incline and body weight, plus the guided walks.
//
// Calories use the ACSM metabolic equations for treadmill walking and running, the ones exercise
// labs use: oxygen per kg per minute from speed and grade, then about 5 kcal per litre of oxygen.
//   walking: VO2 = 0.1·v + 1.8·v·grade + 3.5
//   running: VO2 = 0.2·v + 0.9·v·grade + 3.5      (v in metres per minute, grade as a fraction)
// Walking is used up to 6.4 km/h, running from 8 km/h, and a blend in between (a fast walk and a
// slow jog cost about the same there).

export interface Segment {
  /** How long, in seconds. */
  sec: number;
  kmh: number;
  /** Incline in percent. */
  incline: number;
}

export interface TreadmillPreset {
  id: string;
  name: string;
  detail: string;
  segments: Segment[];
}

export const SPEED = { min: 1, max: 20, step: 0.1 };
export const INCLINE = { min: 0, max: 15, step: 0.5 };

const WALK_UP_TO = 6.4;
const RUN_FROM = 8;

function vo2(kmh: number, incline: number) {
  const v = (kmh * 1000) / 60;
  const g = Math.max(0, incline) / 100;
  const walk = 0.1 * v + 1.8 * v * g + 3.5;
  const run = 0.2 * v + 0.9 * v * g + 3.5;
  if (kmh <= WALK_UP_TO) return walk;
  if (kmh >= RUN_FROM) return run;
  const f = (kmh - WALK_UP_TO) / (RUN_FROM - WALK_UP_TO);
  return walk + (run - walk) * f;
}

/** Calories a minute at this speed and incline for someone this heavy. */
export function kcalPerMin(kmh: number, incline: number, kg: number) {
  if (kmh <= 0) return 0;
  return (vo2(kmh, incline) * kg * 5) / 1000;
}

export const isRun = (kmh: number) => kmh >= RUN_FROM;

export const segKcal = (s: Segment, kg: number) => kcalPerMin(s.kmh, s.incline, kg) * (s.sec / 60);
export const segMetres = (s: Segment) => (s.kmh * 1000 * s.sec) / 3600;
/** Height gained: the distance walked times the grade. */
export const segClimb = (s: Segment) => segMetres(s) * (s.incline / 100);

const sum = (list: Segment[], f: (s: Segment) => number) => list.reduce((a, s) => a + f(s), 0);
export const totalSec = (list: Segment[]) => sum(list, (s) => s.sec);
export const totalKcal = (list: Segment[], kg: number) => sum(list, (s) => segKcal(s, kg));
export const totalMetres = (list: Segment[]) => sum(list, segMetres);
export const totalClimb = (list: Segment[]) => sum(list, segClimb);

/** The first `seconds` of a plan, cut where it falls inside a step. */
export function upTo(list: Segment[], seconds: number): Segment[] {
  const out: Segment[] = [];
  let left = seconds;
  for (const s of list) {
    if (left <= 0) break;
    out.push({ ...s, sec: Math.min(s.sec, left) });
    left -= s.sec;
  }
  return out;
}

/** Where `seconds` falls in a plan: which step, how far into it, and how long until it changes. */
export function at(list: Segment[], seconds: number) {
  let t = 0;
  for (let i = 0; i < list.length; i++) {
    if (seconds < t + list[i].sec) return { index: i, into: seconds - t, left: t + list[i].sec - seconds, done: false };
    t += list[i].sec;
  }
  return { index: list.length - 1, into: list[list.length - 1]?.sec ?? 0, left: 0, done: true };
}

/** Seconds for each full kilometre, from what was walked (for run history and best times). */
export function splitsOf(list: Segment[]): number[] {
  const out: number[] = [];
  let metres = 0;
  let secs = 0;
  for (const s of list) {
    const mps = (s.kmh * 1000) / 3600;
    let left = s.sec;
    while (left > 0 && mps > 0) {
      const need = (1000 - metres) / mps;
      if (need <= left) {
        secs += need;
        out.push(Math.round(secs));
        left -= need;
        metres = 0;
        secs = 0;
      } else {
        metres += mps * left;
        secs += left;
        left = 0;
      }
    }
  }
  return out;
}

const seg = (min: number, kmh: number, incline: number): Segment => ({ sec: Math.round(min * 60), kmh, incline });

export const PRESETS: TreadmillPreset[] = [
  { id: "12-3-30", name: "12-3-30", detail: "12% incline · 4.8 km/h · 30 min", segments: [seg(30, 4.8, 12)] },
  {
    id: "pyramid",
    name: "Hill pyramid",
    detail: "Up to 10% and back down · 5.5 km/h · 30 min",
    segments: [seg(5, 5, 1), ...[4, 6, 8, 10, 8, 6, 4].map((i) => seg(3, 5.5, i)), seg(4, 4.5, 0)],
  },
  {
    id: "intervals",
    name: "Walk / run intervals",
    detail: "6 × 2 min run at 9 km/h, 2 min walk · 30 min",
    segments: [seg(5, 5, 1), ...Array.from({ length: 6 }, () => [seg(2, 9, 1), seg(2, 5.5, 1)]).flat(), seg(1, 4.5, 0)],
  },
];

/** "Too hard": the rest of the walk a notch easier (slower, and a lower hill). */
export const easier = (s: Segment): Segment => ({ ...s, kmh: Math.max(SPEED.min, round1(s.kmh * 0.9)), incline: Math.max(0, s.incline - 2) });

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const clampSpeed = (n: number) => Math.min(SPEED.max, Math.max(SPEED.min, round1(n)));
export const clampIncline = (n: number) => Math.min(INCLINE.max, Math.max(INCLINE.min, Math.round(n * 2) / 2));

/** Pace in seconds per km at a speed. */
export const paceAt = (kmh: number) => (kmh > 0 ? 3600 / kmh : 0);

/** METs at this speed and incline (1 MET = resting). */
export const metsAt = (kmh: number, incline: number) => (kmh > 0 ? vo2(kmh, incline) / 3.5 : 1);

/** How hard it is right now, whatever you weigh: for the label on the flame. */
export function effort(kmh: number, incline: number): "easy" | "steady" | "hard" {
  const m = metsAt(kmh, incline);
  if (m < 4) return "easy";
  if (m < 6.5) return "steady";
  return "hard";
}

/** Metres covered after `seconds` of a walk (for racing an earlier one). */
export const metresAt = (list: Segment[], seconds: number) => totalMetres(upTo(list, seconds));

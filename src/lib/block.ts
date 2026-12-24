import { roundLoad } from "./units";
// Training blocks (mesocycles, like RP Hypertrophy): 4 to 6 weeks where each lift gets one more
// set every week (up to three more), then a deload week at about half the sets and a little less
// weight. After each planned workout in a block, three quick answers (pump, soreness, joints)
// nudge that day's sets for the rest of the block: up when it was easy, down when it was too much.

export interface BlockState {
  /** When week 1 started (YYYY-MM-DD). */
  start: string;
  weeks: 4 | 5 | 6;
  /** Extra (or fewer) sets per lift for a plan day, by its template key, from the feedback. */
  adjust: Record<string, number>;
  /** Weight steps (2.5% each) per plan day, by its template key, from the feedback. */
  load?: Record<string, number>;
}

const DAY = 86_400_000;
const dayNumber = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
};

/** The block's week on a day (1-based; past the last week means the block is over). */
export const blockWeek = (b: BlockState, today: string) => Math.floor((dayNumber(today) - dayNumber(b.start)) / 7) + 1;
export const isDeload = (b: BlockState, week: number) => week === b.weeks;
export const blockOver = (b: BlockState, today: string) => blockWeek(b, today) > b.weeks;

/** Sets for a lift that normally has `base`, in this week of the block. */
export function blockSets(base: number, week: number, weeks: number, adjust = 0) {
  if (week >= weeks) return Math.max(1, Math.ceil(base / 2));
  return Math.max(1, base + Math.min(week - 1, 3) + adjust);
}

export type Pump = "low" | "good" | "great";
export type Soreness = "none" | "some" | "very";
export type Joints = "fine" | "achy" | "painful";

/** How the answers move the day's sets: -1, 0 or +1 (kept between -1 and +2 overall). */
export function feedbackDelta(pump: Pump, soreness: Soreness, joints: Joints) {
  if (joints === "painful" || soreness === "very") return -1;
  if (pump === "low" && soreness === "none" && joints === "fine") return 1;
  return 0;
}
export const clampAdjust = (v: number) => Math.max(-1, Math.min(2, v));

/**
 * Reps to leave in the tank this week: 3 in week 1, coming down to 0 (a hard last set) in the last
 * week before the deload. The deload itself stays easy.
 */
export function blockRir(week: number, weeks: number) {
  if (week >= weeks) return 4;
  const hard = weeks - 1;
  if (hard <= 1) return 2;
  return Math.max(0, Math.min(3, Math.round(3 - (3 * (week - 1)) / (hard - 1))));
}
/** As shown in the plan: "3", "0" or "3–4" for the deload. */
export const blockRirText = (week: number, weeks: number) => (week >= weeks ? "3–4" : String(blockRir(week, weeks)));

/** How much of the usual weight to use: the feedback's steps (2.5% each), and 10% less on the deload. */
export function blockFactor(week: number, weeks: number, load = 0) {
  return (week >= weeks ? 0.9 : 1) * (1 + 0.025 * load);
}
/** A weight for the block week, rounded to what plates make (2.5 kg). */
export const blockKg = (kg: number, factor: number) => Math.max(0, roundLoad(kg * factor));

/** How the answers move the day's weight, in 2.5% steps. */
export function feedbackLoad(pump: Pump, soreness: Soreness, joints: Joints) {
  if (joints === "painful") return -2;
  if (joints === "achy" || soreness === "very") return -1;
  if (pump === "low" && soreness === "none") return 1;
  return 0;
}
/** Kept between 10% lighter and 5% heavier. */
export const clampLoad = (v: number) => Math.max(-4, Math.min(2, v));

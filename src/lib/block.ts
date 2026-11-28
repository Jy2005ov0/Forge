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

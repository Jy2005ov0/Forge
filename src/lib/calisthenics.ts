// Calisthenics · 28 days: a bodyweight plan with skill paths. A quick test on day 1 sets where
// each path starts; every step unlocks the next when its target is hit on every set; a retest on
// day 14 and day 28 can move a path on further.

export type CaliEquip = "floor" | "bar" | "bars";
export type CaliPath = "push" | "pull" | "dip" | "legs" | "core" | "hand";
export const CALI_PATHS: CaliPath[] = ["push", "pull", "dip", "legs", "core", "hand"];

/** The day-1 (and retest) numbers: push-ups, pull-ups and squats in a row, plank seconds. */
export interface CaliTest {
  push: number;
  pull: number;
  squat: number;
  plank: number;
}

export interface CaliState {
  equip: CaliEquip;
  /** The step each path is on (0-based). */
  lv: Record<CaliPath, number>;
  /** Workouts of the plan done when each path reached its step (sizes the first sets of a new step). */
  since: Record<CaliPath, number>;
  test: CaliTest;
  /** The first test, to show how far you've come. */
  first: CaliTest;
}

export interface CaliStep {
  name: string;
  /** Reps, or seconds for a hold, on every set to unlock the next step. */
  target: number;
  hold?: boolean;
}

const s = (name: string, target: number, hold = false): CaliStep => ({ name, target, hold });

/** Each path's steps for this equipment, easiest first. */
export function caliSteps(path: CaliPath, equip: CaliEquip): CaliStep[] {
  const bar = equip !== "floor";
  switch (path) {
    case "push":
      return [s("Incline push-up", 12), s("Push-up", 15), s("Diamond push-up", 12), s("Archer push-up", 8), s("Pseudo planche push-up", 8)];
    case "pull":
      return bar
        ? [s("Dead hang", 30, true), s("Scapular pull-up", 10), s("Negative pull-up", 5), s("Pull-up", 8), s("Archer pull-up", 5), s("Muscle-up", 3)]
        : [s("Superman hold", 30, true), s("Inverted row", 12)];
    case "dip":
      return equip === "bars" ? [s("Bench dip", 15), s("Chest dip", 10), s("Parallel bar dip, straight body", 12)] : [s("Bench dip", 15)];
    case "legs":
      return [s("Bodyweight squat", 25), s("Bodyweight lunge", 12), s("Cossack squat", 10), s("Shrimp squat", 6), s("Pistol squat", 5)];
    case "core":
      return bar
        ? [s("Plank", 60, true), s("Hollow body hold", 30, true), s("Hanging knee raise", 12), s("Hanging leg raise", 10), s("L-sit", 20, true)]
        : [s("Plank", 60, true), s("Hollow body hold", 30, true), s("Leg raise (lying)", 15), s("L-sit", 15, true)];
    case "hand":
      return [s("Pike push-up", 10), s("Elevated pike push-up", 8), s("Wall handstand hold", 30, true), s("Handstand hold (freestanding)", 15, true)];
  }
}

/** What each path is working towards, for the list. */
export const caliTitle = (p: CaliPath, equip: CaliEquip) => (p === "pull" && equip === "floor" ? "Rows" : CALI_TITLES[p]);
const CALI_TITLES: Record<CaliPath, string> = {
  push: "Push-ups",
  pull: "Pull-ups",
  dip: "Dips",
  legs: "Pistol squat",
  core: "L-sit",
  hand: "Handstand",
};

const band = (n: number, cuts: number[]) => cuts.filter((c) => n >= c).length;

/** Where each path starts from the test numbers. */
export function levelsFromTest(t: CaliTest, equip: CaliEquip): Record<CaliPath, number> {
  const push = band(t.push, [5, 15, 25, 35]);
  const bar = equip !== "floor";
  const lv: Record<CaliPath, number> = {
    push,
    pull: bar ? band(t.pull, [1, 4, 10, 15]) + 1 : push >= 1 ? 1 : 0,
    dip: equip === "bars" ? band(push, [2, 3]) : 0,
    legs: band(t.squat, [20, 40, 60]),
    core: band(t.plank, [45, 90]),
    hand: band(push, [2, 3]),
  };
  for (const p of CALI_PATHS) lv[p] = Math.min(lv[p], caliSteps(p, equip).length - 1);
  return lv;
}

export function startCali(equip: CaliEquip, test: CaliTest): CaliState {
  const lv = levelsFromTest(test, equip);
  const since = Object.fromEntries(CALI_PATHS.map((p) => [p, 0])) as Record<CaliPath, number>;
  return { equip, lv, since, test, first: test };
}

/** The step a path is on now. */
export const caliStep = (c: CaliState, p: CaliPath) => caliSteps(p, c.equip)[Math.min(c.lv[p], caliSteps(p, c.equip).length - 1)];
/** True once the last step of a path is unlocked. */
export const caliTop = (c: CaliState, p: CaliPath) => c.lv[p] >= caliSteps(p, c.equip).length - 1;

/** How much of a step's target to do: 70% for the first workouts on a new step, then 85%, then all of it. */
export function caliReps(c: CaliState, p: CaliPath, done: number) {
  const st = caliStep(c, p);
  const k = Math.min(2, Math.floor(Math.max(0, done - c.since[p]) / 4));
  const r = st.target * (0.7 + 0.15 * k);
  return st.hold ? Math.max(5, Math.round(r / 5) * 5) : Math.max(1, Math.round(r));
}

/** After a workout: a path moves to its next step when its step was done for the target on every set;
 *  a test day can move paths on further. */
export function advanceCali(c: CaliState, exercises: { name: string; sets?: { reps: number; done: boolean }[] }[], doneBefore: number, test: boolean): CaliState {
  const lv = { ...c.lv };
  const since = { ...c.since };
  for (const p of CALI_PATHS) {
    const st = caliStep(c, p);
    const sets = exercises.filter((e) => e.name === st.name).flatMap((e) => e.sets ?? []);
    if (sets.length && !caliTop(c, p) && sets.every((x) => x.done && x.reps >= st.target)) {
      lv[p] += 1;
      since[p] = doneBefore + 1;
    }
  }
  let next = { ...c, lv, since };
  if (test) {
    const best = (name: string) => Math.max(0, ...exercises.filter((e) => e.name === name).flatMap((e) => (e.sets ?? []).filter((x) => x.done).map((x) => x.reps)));
    const t: CaliTest = {
      push: Math.max(c.test.push, best("Push-up")),
      pull: Math.max(c.test.pull, best("Pull-up")),
      squat: Math.max(c.test.squat, best("Bodyweight squat")),
      plank: Math.max(c.test.plank, best("Plank")),
    };
    const fromTest = levelsFromTest(t, c.equip);
    for (const p of CALI_PATHS)
      if (fromTest[p] > lv[p]) {
        lv[p] = fromTest[p];
        since[p] = doneBefore + 1;
      }
    next = { ...next, lv, since, test: t };
  }
  return next;
}

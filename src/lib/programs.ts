import { roundLoad } from "./units";
import { EXERCISE_BY_NAME } from "../data/exercises";
import type { SessionExercise, WorkoutSession } from "./types";

// Famous training programs (like the library in Boostcamp), and the engine that runs them: which
// workout is next, the weight for every set, and how the weights move after each workout.
//
// Three kinds of progression:
// - "linear": a set weight that goes up after a workout where every set hit its reps (2.5 kg on
//   upper-body lifts, 5 kg on squats and deadlifts); three misses in a row take it down 10%.
// - "pct": sets as a share of a training max (5/3/1). The training max goes up after each 4-week
//   cycle.
// - "double": a rep range; the weight comes from last time (more reps first, then more weight),
//   like the rest of the app.

export type Progression = "linear" | "pct" | "double";

export interface ProgramLift {
  name: string;
  sets: number;
  /** Reps per set ("5", "3+" for as many as possible, or a range like "8–12"). */
  reps: string;
  kind: Progression;
  /** Which weight it uses: lifts that share a key move together (GZCLP's tiers have their own). */
  key?: string;
  /** For "pct": the % of training max for each set, per week of the 4-week cycle. */
  pct?: number[][];
  /** For "pct": reps per set, per week, when they differ from `reps`. */
  pctReps?: string[][];
  /** Rest between sets, seconds. */
  rest: number;
  /** How the sets are described when it isn't plain sets × reps, with its numbers. */
  note?: [string, Record<string, string | number>?];
}

export interface ProgramDay {
  title: string;
  lifts: ProgramLift[];
}

export interface Program {
  id: string;
  name: string;
  level: "Beginner" | "Intermediate";
  days: number;
  /** How long it's usually run for, in weeks. */
  weeks: number;
  goal: string;
  about: string;
  rotation: ProgramDay[];
  /** "pct" programs cycle through 4 weeks; others repeat the rotation. */
  cycle?: 4;
}

/** How much a lift goes up: 5 kg for squats, deadlifts and big leg lifts, 2.5 kg for the rest. */
export const increment = (name: string) => (/squat|deadlift|leg press|lunge|hip thrust/i.test(name) ? 5 : 2.5);

const lin = (name: string, sets: number, reps: string, rest = 180, key?: string): ProgramLift => ({ name, sets, reps, kind: "linear", rest, key });
const dbl = (name: string, sets: number, reps: string, rest = 90): ProgramLift => ({ name, sets, reps, kind: "double", rest });
// 5/3/1: three main sets a week, the last one for as many reps as you can (except deload week).
const WAVE = [
  [0.65, 0.75, 0.85],
  [0.7, 0.8, 0.9],
  [0.75, 0.85, 0.95],
  [0.4, 0.5, 0.6],
];
const WAVE_REPS = [
  ["5", "5", "5+"],
  ["3", "3", "3+"],
  ["5", "3", "1+"],
  ["5", "5", "5"],
];
const main531 = (name: string): ProgramLift => ({ name, sets: 3, reps: "5", kind: "pct", key: name, pct: WAVE, pctReps: WAVE_REPS, rest: 180 });
/** 5/3/1 "first set last": 5×5 at the first set's weight of the week. */
const fsl = (name: string): ProgramLift => ({ name, sets: 5, reps: "5", kind: "pct", key: name, pct: WAVE.map((w) => [w[0], w[0], w[0], w[0], w[0]]), rest: 120, note: ["5 × 5 at the first set's weight"] });
/** Fixed % sets each week, for a squat cycle like Smolov Jr. (week 4 is a light test week). */
const pctSets = (name: string, sets: number, reps: number, base: number): ProgramLift => ({
  name,
  sets,
  reps: String(reps),
  kind: "pct",
  key: name,
  pct: [base, base + 0.03, base + 0.06, 0.5].map((x, w) => Array.from({ length: w === 3 ? 3 : sets }, () => x)),
  pctReps: [0, 1, 2, 3].map((w) => Array.from({ length: w === 3 ? 3 : sets }, () => (w === 3 ? "5" : String(reps)))),
  rest: 180,
  note: ["{sets} × {reps} at {pct}%, heavier each week", { sets, reps, pct: Math.round(base * 100) }],
});
const bbb = (name: string): ProgramLift => ({ name, sets: 5, reps: "10", kind: "pct", key: name, pct: [0, 1, 2, 3].map(() => [0.5, 0.5, 0.5, 0.5, 0.5]), rest: 90 });

export const PROGRAMS: Program[] = [
  {
    id: "sl5x5",
    name: "StrongLifts 5×5",
    level: "Beginner",
    days: 3,
    weeks: 12,
    goal: "Strength",
    about: "Two alternating workouts, three days a week, five sets of five on the big barbell lifts. Add weight every workout while you can: the simplest way to get strong fast.",
    rotation: [
      { title: "Workout A", lifts: [lin("Barbell back squat", 5, "5"), lin("Barbell bench press", 5, "5"), lin("Barbell row", 5, "5")] },
      { title: "Workout B", lifts: [lin("Barbell back squat", 5, "5"), lin("Overhead press (barbell)", 5, "5"), lin("Deadlift", 1, "5")] },
    ],
  },
  {
    id: "ss",
    name: "Starting Strength",
    level: "Beginner",
    days: 3,
    weeks: 12,
    goal: "Strength",
    about: "Mark Rippetoe's classic: three sets of five on squats every workout, bench and press alternating, one heavy set of deadlifts. Few exercises, steady weekly gains.",
    rotation: [
      { title: "Workout A", lifts: [lin("Barbell back squat", 3, "5"), lin("Barbell bench press", 3, "5"), lin("Deadlift", 1, "5")] },
      { title: "Workout B", lifts: [lin("Barbell back squat", 3, "5"), lin("Overhead press (barbell)", 3, "5"), lin("Power clean", 5, "3")] },
    ],
  },
  {
    id: "gzclp",
    name: "GZCLP",
    level: "Beginner",
    days: 4,
    weeks: 12,
    goal: "Strength & size",
    about: "Cody Lefever's tiers: a heavy main lift (T1, 5×3), a lighter second lift (T2, 3×10) and pump work (T3, 3×15). More volume than 5×5, still adding weight every week.",
    rotation: [
      { title: "Day 1", lifts: [lin("Barbell back squat", 5, "3", 180, "T1 squat"), lin("Barbell bench press", 3, "10", 120, "T2 bench"), dbl("Lat pulldown", 3, "15–20", 60)] },
      { title: "Day 2", lifts: [lin("Overhead press (barbell)", 5, "3", 180, "T1 press"), lin("Deadlift", 3, "10", 120, "T2 deadlift"), dbl("One-arm dumbbell row", 3, "15–20", 60)] },
      { title: "Day 3", lifts: [lin("Barbell bench press", 5, "3", 180, "T1 bench"), lin("Barbell back squat", 3, "10", 120, "T2 squat"), dbl("Lat pulldown", 3, "15–20", 60)] },
      { title: "Day 4", lifts: [lin("Deadlift", 5, "3", 180, "T1 deadlift"), lin("Overhead press (barbell)", 3, "10", 120, "T2 press"), dbl("One-arm dumbbell row", 3, "15–20", 60)] },
    ],
  },
  {
    id: "531bbb",
    name: "5/3/1 Boring But Big",
    level: "Intermediate",
    days: 4,
    weeks: 12,
    goal: "Strength & size",
    about: "Jim Wendler's 4-week waves on four lifts (5s, 3s, 5/3/1, then a deload), worked out from a training max of 90% of your best. Then 5×10 of the same lift at half the training max.",
    cycle: 4,
    rotation: [
      { title: "Press day", lifts: [main531("Overhead press (barbell)"), bbb("Overhead press (barbell)"), dbl("Chin-up", 5, "8–10")] },
      { title: "Deadlift day", lifts: [main531("Deadlift"), bbb("Deadlift"), dbl("Hanging leg raise", 5, "10–15")] },
      { title: "Bench day", lifts: [main531("Barbell bench press"), bbb("Barbell bench press"), dbl("One-arm dumbbell row", 5, "10–12")] },
      { title: "Squat day", lifts: [main531("Barbell back squat"), bbb("Barbell back squat"), dbl("Lying leg curl", 5, "10–12")] },
    ],
  },
  {
    id: "phul",
    name: "PHUL",
    level: "Intermediate",
    days: 4,
    weeks: 12,
    goal: "Strength & size",
    about: "Power Hypertrophy Upper Lower: two heavy days for strength and two higher-rep days for muscle, upper and lower body twice a week.",
    rotation: [
      {
        title: "Upper power",
        lifts: [dbl("Barbell bench press", 4, "3–5", 180), dbl("Incline dumbbell press", 3, "6–10", 120), dbl("Barbell row", 4, "3–5", 180), dbl("Lat pulldown", 3, "6–10", 120), dbl("Overhead press (barbell)", 3, "5–8", 120), dbl("Barbell curl", 3, "6–10"), dbl("Skull crusher", 3, "6–10")],
      },
      {
        title: "Lower power",
        lifts: [dbl("Barbell back squat", 4, "3–5", 180), dbl("Deadlift", 3, "3–5", 180), dbl("Leg press", 4, "10–15", 120), dbl("Lying leg curl", 4, "6–10"), dbl("Standing calf raise", 4, "6–10", 60)],
      },
      {
        title: "Upper hypertrophy",
        lifts: [dbl("Incline barbell bench press", 4, "8–12"), dbl("Pec deck / machine fly", 3, "8–12", 75), dbl("Seated cable row", 4, "8–12"), dbl("One-arm dumbbell row", 3, "8–12"), dbl("Dumbbell lateral raise", 3, "10–12", 60), dbl("Dumbbell curl", 3, "8–12", 60), dbl("Triceps pushdown (rope)", 3, "8–12", 60)],
      },
      {
        title: "Lower hypertrophy",
        lifts: [dbl("Front squat", 4, "8–12", 120), dbl("Bulgarian split squat", 3, "8–12"), dbl("Leg extension", 3, "10–15", 60), dbl("Lying leg curl", 3, "10–15", 60), dbl("Seated calf raise", 4, "8–12", 60)],
      },
    ],
  },
  {
    id: "ppl",
    name: "Reddit PPL",
    level: "Beginner",
    days: 6,
    weeks: 12,
    goal: "Size",
    about: "Push, pull, legs, twice a week. A heavy main lift that goes up every workout, then rep-range work for the rest. Lots of volume for growing muscle.",
    rotation: [
      { title: "Pull", lifts: [lin("Deadlift", 1, "5"), dbl("Lat pulldown", 3, "8–12"), dbl("Seated cable row", 3, "8–12"), dbl("Face pull", 5, "15–20", 60), dbl("Hammer curl", 4, "8–12", 60), dbl("Dumbbell curl", 4, "8–12", 60)] },
      { title: "Push", lifts: [lin("Barbell bench press", 5, "5"), dbl("Overhead press (barbell)", 3, "8–12"), dbl("Incline dumbbell press", 3, "8–12"), dbl("Triceps pushdown (rope)", 3, "8–12", 60), dbl("Dumbbell lateral raise", 3, "15–20", 60), dbl("Overhead triceps extension", 3, "8–12", 60)] },
      { title: "Legs", lifts: [lin("Barbell back squat", 3, "5"), dbl("Romanian deadlift", 3, "8–12", 120), dbl("Leg press", 3, "8–12"), dbl("Lying leg curl", 3, "8–12", 60), dbl("Standing calf raise", 5, "8–12", 60)] },
      { title: "Pull (rows)", lifts: [lin("Barbell row", 5, "5"), dbl("Pull-up", 3, "8–12"), dbl("Seated cable row", 3, "8–12"), dbl("Face pull", 5, "15–20", 60), dbl("Hammer curl", 4, "8–12", 60), dbl("Dumbbell curl", 4, "8–12", 60)] },
      { title: "Push (press)", lifts: [lin("Overhead press (barbell)", 5, "5"), dbl("Barbell bench press", 3, "8–12"), dbl("Incline dumbbell press", 3, "8–12"), dbl("Triceps pushdown (rope)", 3, "8–12", 60), dbl("Dumbbell lateral raise", 3, "15–20", 60), dbl("Overhead triceps extension", 3, "8–12", 60)] },
      { title: "Legs", lifts: [lin("Barbell back squat", 3, "5"), dbl("Romanian deadlift", 3, "8–12", 120), dbl("Leg press", 3, "8–12"), dbl("Lying leg curl", 3, "8–12", 60), dbl("Standing calf raise", 5, "8–12", 60)] },
    ],
  },
  {
    id: "greyskull",
    name: "GreySkull LP",
    level: "Beginner",
    days: 3,
    weeks: 12,
    goal: "Strength & size",
    about: "Like 5×5 but friendlier: three sets of five instead of five, so recovery is easier, plus chin-ups and arm work for size. Weight goes up after every workout where you hit all your reps.",
    rotation: [
      { title: "Workout A", lifts: [lin("Barbell bench press", 3, "5"), lin("Barbell row", 3, "5"), lin("Barbell back squat", 3, "5"), dbl("Dumbbell curl", 2, "10–15", 60)] },
      { title: "Workout B", lifts: [lin("Overhead press (barbell)", 3, "5"), dbl("Chin-up", 3, "6–10"), lin("Deadlift", 1, "5"), dbl("Overhead triceps extension", 2, "10–15", 60)] },
    ],
  },
  {
    id: "fullbody3",
    name: "Full body, 3 days",
    level: "Beginner",
    days: 3,
    weeks: 12,
    goal: "Strength & size",
    about: "The whole body three times a week with a rep range on every lift: add reps until you reach the top of the range, then add weight. A good first program at any gym.",
    rotation: [
      { title: "Day A", lifts: [dbl("Barbell back squat", 3, "6–10", 150), dbl("Barbell bench press", 3, "6–10", 120), dbl("Lat pulldown", 3, "8–12"), dbl("Romanian deadlift", 2, "8–12", 120), dbl("Plank", 3, "30–60", 60)] },
      { title: "Day B", lifts: [dbl("Deadlift", 3, "5–8", 180), dbl("Overhead press (barbell)", 3, "6–10", 120), dbl("Seated cable row", 3, "8–12"), dbl("Leg press", 3, "10–15"), dbl("Dumbbell curl", 2, "10–15", 60)] },
      { title: "Day C", lifts: [dbl("Front squat", 3, "6–10", 150), dbl("Incline dumbbell press", 3, "8–12"), dbl("Pull-up", 3, "5–10", 120), dbl("Walking lunge", 2, "10–12"), dbl("Triceps pushdown (rope)", 2, "10–15", 60)] },
    ],
  },
  {
    id: "upperlower4",
    name: "Upper / lower, 4 days",
    level: "Beginner",
    days: 4,
    weeks: 12,
    goal: "Size",
    about: "Upper body and lower body twice a week each, with rep ranges throughout. Enough sets for steady muscle growth and plenty of rest between sessions.",
    rotation: [
      { title: "Upper A", lifts: [dbl("Barbell bench press", 4, "6–8", 150), dbl("Barbell row", 4, "6–8", 150), dbl("Seated dumbbell shoulder press", 3, "8–12"), dbl("Lat pulldown", 3, "10–12"), dbl("Dumbbell curl", 3, "10–12", 60), dbl("Triceps pushdown (rope)", 3, "10–12", 60)] },
      { title: "Lower A", lifts: [dbl("Barbell back squat", 4, "6–8", 180), dbl("Romanian deadlift", 3, "8–10", 150), dbl("Leg extension", 3, "12–15", 60), dbl("Lying leg curl", 3, "10–12", 60), dbl("Standing calf raise", 4, "10–15", 60)] },
      { title: "Upper B", lifts: [dbl("Overhead press (barbell)", 4, "6–8", 150), dbl("Pull-up", 4, "6–10", 120), dbl("Incline dumbbell press", 3, "8–12"), dbl("Seated cable row", 3, "10–12"), dbl("Dumbbell lateral raise", 3, "12–15", 60), dbl("Hammer curl", 3, "10–12", 60)] },
      { title: "Lower B", lifts: [dbl("Deadlift", 3, "4–6", 180), dbl("Leg press", 3, "10–12", 120), dbl("Bulgarian split squat", 3, "8–12"), dbl("Hip thrust", 3, "8–12"), dbl("Seated calf raise", 4, "12–15", 60)] },
    ],
  },
  {
    id: "dbfull",
    name: "Dumbbells only: full body",
    level: "Beginner",
    days: 3,
    weeks: 12,
    goal: "Strength & size",
    about: "For training at home with a pair of dumbbells and a bench. Three full-body workouts a week; add reps until the top of the range, then pick heavier dumbbells.",
    rotation: [
      { title: "Day A", lifts: [dbl("Goblet squat", 3, "8–12"), dbl("Dumbbell bench press", 3, "8–12"), dbl("One-arm dumbbell row", 3, "8–12"), dbl("Dumbbell Romanian deadlift", 3, "8–12"), dbl("Dumbbell lateral raise", 2, "12–15", 60), dbl("Dumbbell Russian twist", 2, "12–20", 60)] },
      { title: "Day B", lifts: [dbl("Bulgarian split squat", 3, "8–12"), dbl("Seated dumbbell shoulder press", 3, "8–12"), dbl("Chest-supported dumbbell row", 3, "10–12"), dbl("Dumbbell hip thrust", 3, "10–15"), dbl("Hammer curl", 2, "10–12", 60), dbl("Overhead triceps extension", 2, "10–12", 60)] },
      { title: "Day C", lifts: [dbl("Dumbbell front squat", 3, "8–12"), dbl("Incline dumbbell press", 3, "8–12"), dbl("Dumbbell seal row", 3, "10–12"), dbl("Walking lunge", 2, "10–12"), dbl("Dumbbell push press", 3, "6–10"), dbl("Dumbbell dead bug", 2, "8–12", 60)] },
    ],
  },
  {
    id: "dbul",
    name: "Dumbbells only: upper / lower",
    level: "Intermediate",
    days: 4,
    weeks: 12,
    goal: "Size",
    about: "Four days a week at home with dumbbells: upper and lower body twice each, more sets per muscle than the full-body plan.",
    rotation: [
      { title: "Upper A", lifts: [dbl("Dumbbell bench press", 4, "6–10"), dbl("One-arm dumbbell row", 4, "8–12"), dbl("Seated dumbbell shoulder press", 3, "8–12"), dbl("Dumbbell fly", 3, "10–15", 60), dbl("Dumbbell curl", 3, "10–12", 60), dbl("Dumbbell skull crusher", 3, "10–12", 60)] },
      { title: "Lower A", lifts: [dbl("Goblet squat", 4, "8–12"), dbl("Dumbbell Romanian deadlift", 4, "8–12"), dbl("Reverse lunge", 3, "10–12"), dbl("Single-leg dumbbell calf raise", 3, "12–15", 60), dbl("Dumbbell weighted crunch", 3, "12–15", 60)] },
      { title: "Upper B", lifts: [dbl("Incline dumbbell press", 4, "8–12"), dbl("Dumbbell Pendlay row", 4, "8–10"), dbl("Arnold press", 3, "8–12"), dbl("Rear delt fly", 3, "12–15", 60), dbl("Hammer curl", 3, "10–12", 60), dbl("Dumbbell kickback", 3, "12–15", 60)] },
      { title: "Lower B", lifts: [dbl("Bulgarian split squat", 4, "8–12"), dbl("Dumbbell hip thrust", 4, "10–12"), dbl("Dumbbell sumo deadlift", 3, "8–12"), dbl("Dumbbell step-down", 3, "10–12"), dbl("Dumbbell woodchop", 3, "10–12", 60)] },
    ],
  },
  {
    id: "texas",
    name: "Texas Method",
    level: "Intermediate",
    days: 3,
    weeks: 12,
    goal: "Strength",
    about: "For when adding weight every workout stops working: a hard volume day (5×5), a light day to recover, and a heavy intensity day (one set of 5) where the weekly record goes up.",
    rotation: [
      { title: "Volume day", lifts: [lin("Barbell back squat", 5, "5", 180, "Volume squat"), lin("Barbell bench press", 5, "5", 180, "Volume bench"), lin("Deadlift", 1, "5")] },
      { title: "Light day", lifts: [lin("Barbell back squat", 2, "5", 120, "Light squat"), lin("Overhead press (barbell)", 3, "5", 150, "Light press"), dbl("Chin-up", 3, "6–10"), dbl("Back extension", 3, "10–15", 60)] },
      { title: "Intensity day", lifts: [lin("Barbell back squat", 1, "5", 240, "Heavy squat"), lin("Barbell bench press", 1, "5", 240, "Heavy bench"), lin("Power clean", 5, "3", 120)] },
    ],
  },
  {
    id: "531beg",
    name: "5/3/1 for Beginners",
    level: "Beginner",
    days: 3,
    weeks: 12,
    goal: "Strength",
    about: "Jim Wendler's beginner version: three full-body days, two main lifts each day on 5/3/1 waves, then five sets of five at the first set's weight. Steady, low-stress progress.",
    cycle: 4,
    rotation: [
      { title: "Day 1", lifts: [main531("Barbell back squat"), fsl("Barbell back squat"), main531("Barbell bench press"), fsl("Barbell bench press"), dbl("Chin-up", 5, "5–10")] },
      { title: "Day 2", lifts: [main531("Deadlift"), fsl("Deadlift"), main531("Overhead press (barbell)"), fsl("Overhead press (barbell)"), dbl("Hanging leg raise", 3, "10–15", 60)] },
      { title: "Day 3", lifts: [main531("Barbell bench press"), fsl("Barbell bench press"), main531("Barbell back squat"), fsl("Barbell back squat"), dbl("One-arm dumbbell row", 5, "10–12")] },
    ],
  },
  {
    id: "phat",
    name: "PHAT",
    level: "Intermediate",
    days: 5,
    weeks: 12,
    goal: "Strength & size",
    about: "Layne Norton's Power Hypertrophy Adaptive Training: two heavy power days, then three high-volume days for back and shoulders, legs, and chest and arms.",
    rotation: [
      { title: "Upper power", lifts: [dbl("Barbell row", 3, "3–5", 180), dbl("Pull-up", 2, "6–10", 120), dbl("Dumbbell bench press", 3, "3–5", 180), dbl("Chest dip", 2, "6–10", 120), dbl("Seated dumbbell shoulder press", 3, "6–10", 120), dbl("Barbell curl", 3, "6–10"), dbl("Skull crusher", 3, "6–10")] },
      { title: "Lower power", lifts: [dbl("Barbell back squat", 3, "3–5", 180), dbl("Hack squat", 2, "6–10", 120), dbl("Leg extension", 2, "6–10"), dbl("Romanian deadlift", 3, "5–8", 150), dbl("Lying leg curl", 2, "6–10"), dbl("Standing calf raise", 3, "6–10", 60)] },
      { title: "Back and shoulders", lifts: [dbl("Barbell row", 6, "3", 90), dbl("Lat pulldown", 3, "8–12"), dbl("Seated cable row", 3, "8–12"), dbl("One-arm dumbbell row", 2, "12–15", 60), dbl("Seated dumbbell shoulder press", 3, "8–12"), dbl("Dumbbell lateral raise", 3, "12–20", 60)] },
      { title: "Legs", lifts: [dbl("Front squat", 6, "3", 90), dbl("Hack squat", 3, "8–12"), dbl("Leg press", 2, "12–15"), dbl("Leg extension", 3, "15–20", 60), dbl("Romanian deadlift", 3, "8–12"), dbl("Lying leg curl", 2, "12–15", 60), dbl("Seated calf raise", 4, "10–15", 60)] },
      { title: "Chest and arms", lifts: [dbl("Dumbbell bench press", 6, "3", 90), dbl("Incline dumbbell press", 3, "8–12"), dbl("Cable crossover", 2, "15–20", 60), dbl("Spider curl", 3, "8–12", 60), dbl("Incline dumbbell curl", 2, "12–15", 60), dbl("Triceps pushdown (rope)", 3, "8–12", 60), dbl("Overhead triceps extension", 2, "12–15", 60)] },
    ],
  },
  {
    id: "smolovjr",
    name: "Smolov Jr (squat)",
    level: "Intermediate",
    days: 4,
    weeks: 4,
    goal: "Strength",
    about: "A short, hard squat cycle: four squat days a week at 70–85% of your best, a little heavier each week for three weeks, then a light week before you test a new best. Keep the rest of your training light.",
    cycle: 4,
    rotation: [
      { title: "Day 1: 6×6", lifts: [pctSets("Barbell back squat", 6, 6, 0.7)] },
      { title: "Day 2: 7×5", lifts: [pctSets("Barbell back squat", 7, 5, 0.75)] },
      { title: "Day 3: 8×4", lifts: [pctSets("Barbell back squat", 8, 4, 0.8)] },
      { title: "Day 4: 10×3", lifts: [pctSets("Barbell back squat", 10, 3, 0.85)] },
    ],
  },
  {
    id: "brosplit",
    name: "Body-part split, 5 days",
    level: "Intermediate",
    days: 5,
    weeks: 12,
    goal: "Size",
    about: "The classic gym split: one muscle group a day, lots of sets for it, then a full week to recover. Chest, back, legs, shoulders, arms.",
    rotation: [
      { title: "Chest", lifts: [dbl("Barbell bench press", 4, "6–10", 150), dbl("Incline dumbbell press", 4, "8–12"), dbl("Chest dip", 3, "8–12"), dbl("Cable crossover", 3, "12–15", 60), dbl("Dumbbell fly", 3, "12–15", 60)] },
      { title: "Back", lifts: [dbl("Deadlift", 3, "5–8", 180), dbl("Pull-up", 4, "6–10", 120), dbl("Barbell row", 4, "8–10"), dbl("Seated cable row", 3, "10–12"), dbl("Straight-arm pulldown", 3, "12–15", 60)] },
      { title: "Legs", lifts: [dbl("Barbell back squat", 4, "6–10", 180), dbl("Leg press", 4, "10–12", 120), dbl("Romanian deadlift", 3, "8–12", 120), dbl("Leg extension", 3, "12–15", 60), dbl("Lying leg curl", 3, "12–15", 60), dbl("Standing calf raise", 4, "10–15", 60)] },
      { title: "Shoulders", lifts: [dbl("Overhead press (barbell)", 4, "6–10", 150), dbl("Arnold press", 3, "8–12"), dbl("Dumbbell lateral raise", 4, "12–20", 60), dbl("Face pull", 3, "15–20", 60), dbl("Dumbbell shrug", 3, "10–15", 60)] },
      { title: "Arms", lifts: [dbl("Barbell curl", 4, "8–12"), dbl("Close-grip bench press", 4, "8–12"), dbl("Hammer curl", 3, "10–12", 60), dbl("Triceps pushdown (rope)", 3, "10–12", 60), dbl("Incline dumbbell curl", 3, "12–15", 60), dbl("Overhead triceps extension", 3, "12–15", 60)] },
    ],
  },
];

export const programById = (id: string) => PROGRAMS.find((p) => p.id === id);

/** Someone following a program: where they are and their weights. */
export interface ProgramState {
  id: string;
  /** When it was started (YYYY-MM-DD). */
  start: string;
  /** How many of its workouts are done: the next one is rotation[done % length]. */
  done: number;
  /** Working weights for "linear" lifts, by key. */
  weights: Record<string, number>;
  /** Misses in a row, by key. */
  misses: Record<string, number>;
  /** Training maxes for "pct" lifts, by key. */
  tm: Record<string, number>;
}

export const liftKey = (l: ProgramLift) => l.key ?? l.name;
/** Round to a weight you can load on a bar: the nearest 2.5 kg. */
export const plateRound = (kg: number) => Math.max(0, roundLoad(kg));

/** The lifts whose starting weight (or best for 5/3/1) the person gives when they start. */
export function startingLifts(p: Program): { key: string; name: string; kind: "linear" | "pct" }[] {
  const out = new Map<string, { key: string; name: string; kind: "linear" | "pct" }>();
  for (const d of p.rotation) for (const l of d.lifts) if (l.kind !== "double" && !out.has(liftKey(l))) out.set(liftKey(l), { key: liftKey(l), name: l.name, kind: l.kind });
  return [...out.values()];
}

/** Where the next workout falls: the day of the rotation, the week of the cycle (5/3/1) and the cycle. */
export function position(p: Program, done: number) {
  const day = done % p.rotation.length;
  const round = Math.floor(done / p.rotation.length);
  return { day, week: p.cycle ? (round % p.cycle) + 1 : round + 1, cycle: p.cycle ? Math.floor(round / p.cycle) + 1 : 1 };
}

/** The next workout, with every set's weight and reps filled in. */
export function nextWorkout(p: Program, st: ProgramState): { title: string; week: number; exercises: SessionExercise[] } {
  const { day, week } = position(p, st.done);
  const d = p.rotation[day];
  const exercises = d.lifts.map((l, i): SessionExercise => {
    const ex = EXERCISE_BY_NAME.get(l.name);
    const key = liftKey(l);
    let sets: { reps: number; weightKg: number; done: boolean }[];
    let target = l.reps;
    if (l.kind === "pct") {
      const w = (week - 1) % 4;
      const tm = st.tm[key] ?? 0;
      const reps = l.pctReps?.[w] ?? l.pct![w].map(() => l.reps);
      target = reps.join(", ");
      sets = l.pct![w].map((pct, j) => ({ reps: parseInt(reps[j], 10), weightKg: plateRound(tm * pct), done: false }));
    } else {
      const kg = l.kind === "linear" ? (st.weights[key] ?? 0) : 0;
      sets = Array.from({ length: l.sets }, () => ({ reps: parseInt(l.reps, 10) || 8, weightKg: kg, done: false }));
    }
    return { id: `${Date.now()}-${i}`, exerciseId: ex?.id ?? l.name, name: l.name, kind: "strength", met: ex?.met ?? 5, targetReps: target, restSec: l.rest, sets, prog: key };
  });
  return { title: d.title, week, exercises };
}

/**
 * After a program workout: linear lifts go up when every set hit its reps (down 10% after three
 * misses in a row), training maxes go up after the last workout of a 4-week cycle, and the
 * program moves on to the next workout.
 */
export function advance(p: Program, st: ProgramState, session: WorkoutSession): ProgramState {
  const { day } = position(p, st.done);
  const d = p.rotation[day];
  const weights = { ...st.weights };
  const misses = { ...st.misses };
  const tm = { ...st.tm };
  const seen = new Set<string>();
  for (const l of d.lifts) {
    const key = liftKey(l);
    if (l.kind !== "linear" || seen.has(key)) continue;
    seen.add(key);
    const e = session.exercises.find((x) => x.prog === key || x.name === l.name);
    const work = (e?.sets ?? []).filter((x) => !x.warmup && x.kind !== "drop");
    if (!work.length) continue;
    const want = parseInt(l.reps, 10) || 0;
    const hit = work.length >= l.sets && work.every((x) => x.done && x.reps >= want);
    const used = Math.max(...work.map((x) => x.weightKg), weights[key] ?? 0);
    if (hit) {
      weights[key] = roundLoad(used + increment(l.name), increment(l.name));
      misses[key] = 0;
    } else if ((misses[key] ?? 0) + 1 >= 3) {
      weights[key] = plateRound(used * 0.9);
      misses[key] = 0;
    } else {
      weights[key] = used;
      misses[key] = (misses[key] ?? 0) + 1;
    }
  }
  const done = st.done + 1;
  if (p.cycle && done % (p.rotation.length * p.cycle) === 0) {
    for (const k of Object.keys(tm)) tm[k] = tm[k] + increment(k);
  }
  return { ...st, done, weights, misses, tm };
}

/** A program's starting state from the weights the person gave (a best single for 5/3/1). */
export function startProgram(p: Program, given: Record<string, number>, today: string): ProgramState {
  const weights: Record<string, number> = {};
  const tm: Record<string, number> = {};
  for (const l of startingLifts(p)) {
    const v = given[l.key] ?? 0;
    if (l.kind === "pct") tm[l.key] = plateRound(v * 0.9);
    else weights[l.key] = plateRound(v);
  }
  return { id: p.id, start: today, done: 0, weights, misses: {}, tm };
}

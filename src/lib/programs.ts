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
export const plateRound = (kg: number) => Math.max(0, Math.round(kg / 2.5) * 2.5);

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
      weights[key] = used + increment(l.name);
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

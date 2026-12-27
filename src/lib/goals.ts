import { EXERCISE_BY_NAME } from "../data/exercises";
import { kbDay, type KbState } from "./kettlebell";
import { CALI_PATHS, advanceCali, caliReps, caliStep, type CaliPath, type CaliState } from "./calisthenics";
import { addDays } from "./progress";
import type { Profile, SessionExercise, WorkoutSession } from "./types";

// Goal challenges: a goal with an end date ("visible abs", "first pull-up", "first 5 km run"),
// each with its own day-by-day training plan. The plan counts workouts, not dates: a missed day
// moves the rest of the plan later instead of breaking the challenge.

export type GoalId = "abs" | "lose5" | "pullup" | "pushup50" | "plank5" | "run5k" | "glutes" | "cali28" | "kb28" | "belly6";

/** Someone doing a goal challenge. */
export interface GoalState {
  id: GoalId;
  /** First day (YYYY-MM-DD). */
  start: string;
  /** How many days it was planned for. */
  days: number;
  /** Workouts of the plan finished so far. */
  done: number;
  /** The person's best so far: pull-ups or push-ups in a row, or plank seconds. */
  best?: number;
  /** Calisthenics: equipment, the step of each skill path and the test numbers. */
  cali?: CaliState;
  /** Kettlebell: the bell used. */
  kb?: KbState;
  /** The day the last workout was finished (YYYY-MM-DD), once the plan is complete. */
  finished?: string;
}

export interface GoalDef {
  id: GoalId;
  emoji: string;
  title: string;
  detail: string;
  /** Workouts a week. */
  perWeek: number;
  /** Usual length in days (abs and weight loss work it out for each person). */
  days: number;
  /** Eating less is the main part of it: offers to set the goal to fat loss. */
  cut?: boolean;
  /** Daily steps are part of the checklist. */
  steps?: boolean;
  /** What to ask before starting: the best so far, with its unit and a starting guess. */
  ask?: { label: string; unit: "reps" | "s"; start: number; min: number };
  /** The kind of training, for the list. */
  kind: string;
}

export const GOALS: GoalDef[] = [
  { id: "abs", emoji: "🔥", title: "Visible abs", detail: "Core workouts that get harder each week, full-body strength, daily steps and a calorie deficit.", perWeek: 4, days: 60, cut: true, steps: true, kind: "Core + full body · 4 a week" },
  { id: "lose5", emoji: "⚖️", title: "Lose 5 kg", detail: "Strength and cardio four times a week, with a calorie deficit set for you.", perWeek: 4, days: 70, cut: true, steps: true, kind: "Strength + cardio · 4 a week" },
  { id: "pullup", emoji: "🧗", title: "First pull-up", detail: "Hangs, slow lowering, rows and assisted pull-ups until you can do one on your own.", perWeek: 3, days: 42, ask: { label: "Pull-ups you can do now", unit: "reps", start: 0, min: 0 }, kind: "Back + arms · 3 a week" },
  { id: "pushup50", emoji: "💪", title: "50 push-ups in a row", detail: "Push-up sets that build up each week, with a test every two weeks.", perWeek: 3, days: 42, ask: { label: "Push-ups you can do now", unit: "reps", start: 10, min: 0 }, kind: "Push-ups · 3 a week" },
  { id: "plank5", emoji: "⏱️", title: "Plank for 5 minutes", detail: "A plank every day that grows a little each time.", perWeek: 7, days: 30, ask: { label: "How long you can hold a plank now", unit: "s", start: 30, min: 5 }, kind: "Plank · every day" },
  { id: "run5k", emoji: "🏃", title: "First 5 km run", detail: "Run-walk sessions three times a week, from 1-minute runs to a full 5 km.", perWeek: 3, days: 56, steps: true, kind: "Run-walk · 3 a week" },
  { id: "cali28", emoji: "🤸", title: "Calisthenics · 28 days", detail: "Bodyweight only, at home or in the park. A quick test sets your level; push-ups, pull-ups, dips, legs, core and handstand each move up a step when you hit the target.", perWeek: 4, days: 28, kind: "Bodyweight · 4 a week" },
  { id: "kb28", emoji: "🔔", title: "Kettlebell · 28 days", detail: "One kettlebell and a complex a day: moves done back to back with no rest, for a few rounds. Each week adds a move and a round, up to the full eight-move complex.", perWeek: 5, days: 28, kind: "One kettlebell · 5 a week" },
  { id: "belly6", emoji: "🎯", title: "Belly · 6 steps", detail: "Six core moves in the same order every time: plank, dead bug, glute bridge, mountain climbers, side plank, then a stretch. Every other day, a little longer each week.", perWeek: 3, days: 28, kind: "Core · 3 a week" },
  { id: "glutes", emoji: "🍑", title: "Stronger glutes and legs", detail: "Lower-body sessions three times a week, heavier every two weeks.", perWeek: 3, days: 45, kind: "Lower body · 3 a week" },
];

export const goalById = (id: string) => GOALS.find((g) => g.id === id);

/** Workouts in the whole plan. */
export const totalWorkouts = (def: GoalDef, days: number) => Math.max(1, Math.round((days / 7) * def.perWeek));

const bmiOf = (p: Pick<Profile, "weightKg" | "heightCm">) => p.weightKg / (p.heightCm / 100) ** 2;

/** Body fat from BMI, age and sex (Deurenberg 1991): a rough guide, not a measurement. */
export function bodyFatPct(p: Pick<Profile, "weightKg" | "heightCm" | "age" | "sex">) {
  const male = p.sex === "male" ? 1 : 0;
  return Math.max(4, 1.2 * bmiOf(p) + 0.23 * p.age - 10.8 * male - 5.4);
}

const weeksToDays = (weeks: number) => Math.ceil(weeks) * 7;

/** A safe pace of fat loss: about 0.7% of body weight a week, 0.4–0.9 kg. */
const safeRate = (kg: number) => Math.min(0.9, Math.max(0.4, kg * 0.007));

export interface GoalFit {
  /** The length worked out for this person, in days. */
  days: number;
  /** False when the goal doesn't suit them (losing 5 kg would take them below a healthy weight). */
  ok: boolean;
  /** For abs: estimated body fat now and where abs usually show. */
  bodyFat?: number;
  target?: number;
  /** Kilos to lose, and the pace a week. */
  loseKg?: number;
  rate?: number;
  /** The plan covers only the first part of a longer road (abs for someone far from it). */
  capped?: boolean;
}

/** The most a challenge runs for; a longer road starts with this much. */
export const MAX_DAYS = 182;

/** How long this goal takes for this person. */
export function goalFit(def: GoalDef, p: Pick<Profile, "weightKg" | "heightCm" | "age" | "sex">): GoalFit {
  if (def.id === "abs") {
    const bodyFat = bodyFatPct(p);
    const target = p.sex === "male" ? 12 : 19;
    const loseKg = bodyFat > target ? (p.weightKg * (bodyFat - target)) / (100 - target) : 0;
    const rate = safeRate(p.weightKg);
    const days = Math.max(30, weeksToDays(loseKg / rate));
    return { days: Math.min(days, MAX_DAYS), ok: true, bodyFat, target, loseKg, rate, capped: days > MAX_DAYS };
  }
  if (def.id === "lose5") {
    const rate = Math.min(0.8, safeRate(p.weightKg));
    const after = { ...p, weightKg: p.weightKg - 5 };
    return { days: Math.max(42, weeksToDays(5 / rate)), ok: bmiOf(after) >= 18.5, loseKg: 5, rate };
  }
  return { days: def.days, ok: true };
}

/** The lengths to pick from: the one worked out for this person, then up to two slower, easier ones.
 *  Shorter ones aren't offered: they'd be too fast (the sheet says so in one line). */
export function lengthChoices(def: GoalDef, fit: GoalFit): { days: number; realistic: boolean }[] {
  if (!def.cut) return [{ days: def.days, realistic: true }];
  const slower = [30, 60, 90, 120, 150, 180].filter((d) => d > fit.days + 6).slice(0, 2);
  if (!slower.length && fit.days + 30 <= MAX_DAYS) slower.push(fit.days + 30);
  return [fit.days, ...slower].map((days) => ({ days, realistic: true }));
}

// ── The workouts ──

let n = 0;
const nid = () => `${Date.now()}-${n++}`;

/** Sets of a move: reps, or seconds for a hold ("45 s"). */
function sets(name: string, count: number, reps: number, rest = 60, hold = false, max = false): SessionExercise {
  const ex = EXERCISE_BY_NAME.get(name);
  const r = Math.max(1, Math.round(reps));
  return {
    id: nid(),
    exerciseId: ex?.id ?? name,
    name,
    kind: "strength",
    met: ex?.met ?? 4,
    targetReps: max ? "max" : hold ? `${r} s` : String(r),
    restSec: rest,
    sets: Array.from({ length: count }, () => ({ reps: r, weightKg: 0, done: false })),
  };
}
const hold = (name: string, count: number, secs: number, rest = 45) => sets(name, count, Math.min(300, Math.round(secs / 5) * 5), rest, true);

function cardio(name: string, minutes: number): SessionExercise {
  const ex = EXERCISE_BY_NAME.get(name);
  return { id: nid(), exerciseId: ex?.id ?? name, name, kind: "cardio", met: ex?.met ?? 5, minutes: Math.max(1, Math.round(minutes)) };
}

export interface GoalWorkout {
  title: string;
  /** Extra words on how to do it (run-walk intervals). */
  note?: [string, Record<string, string | number>?];
  /** A test of the best so far: finishing it updates the best. */
  test?: boolean;
  exercises: SessionExercise[];
  /** How the workout reads in a list, when that's clearer than its exercises (run-walk): label, its values, amount. */
  rows?: [string, Record<string, string | number>, string, Record<string, string | number>][];
}

// Run-walk weeks: minutes running, minutes walking, and how many times.
const RUN_WEEKS: [number, number, number][] = [
  [1, 1.5, 8],
  [1.5, 2, 6],
  [3, 1.5, 5],
  [5, 2.5, 3],
  [8, 3, 2],
  [10, 2, 2],
  [20, 0, 1],
  [25, 0, 1],
];

/** Workout number `i` (0-based) of the plan. */
export function goalWorkout(def: GoalDef, st: Pick<GoalState, "days" | "best" | "cali" | "kb">, i: number): GoalWorkout {
  const total = totalWorkouts(def, st.days);
  const week = Math.floor(i / def.perWeek) + 1;
  const slot = i % def.perWeek;
  const last = i >= total - 1;
  const s4 = week >= 5 ? 4 : 3;
  switch (def.id) {
    case "abs": {
      const core = Math.min(90, 25 + 5 * week);
      if (slot === 0)
        return { title: "Core A", exercises: [hold("Plank", s4, core), sets("Crunch", s4, 12 + 2 * week), sets("Leg raise (lying)", 3, 8 + week), sets("Russian twist", 3, 16 + 2 * week), sets("Mountain climber", 3, 20 + 2 * week, 45)] };
      if (slot === 2)
        return { title: "Core B", exercises: [sets("Dead bug", s4, 10 + week), sets("Bicycle crunch", s4, 16 + 2 * week), hold("Side plank", 2, Math.min(60, 15 + 5 * week)), sets("Reverse crunch", 3, 10 + week), hold("Hollow body hold", 3, Math.min(60, 10 + 5 * week))] };
      return { title: "Full body + core", exercises: [sets("Goblet squat", 3, 10, 90), sets("Push-up", 3, 6 + week, 90), sets("One-arm dumbbell row", 3, 10, 90), sets("Dumbbell Romanian deadlift", 3, 10, 90), hold("Plank", 2, core)] };
    }
    case "lose5": {
      const mins = Math.min(40, 20 + 2 * Math.floor((week - 1) / 2) * 2);
      if (slot === 0) return { title: "Strength A", exercises: [sets("Goblet squat", s4, 12, 75), sets("Dumbbell bench press", 3, 10, 75), sets("One-arm dumbbell row", 3, 10, 75), sets("Glute bridge", 3, 12, 60), hold("Plank", 3, Math.min(60, 25 + 5 * week))] };
      if (slot === 2) return { title: "Strength B", exercises: [sets("Dumbbell Romanian deadlift", s4, 10, 75), sets("Seated dumbbell shoulder press", 3, 10, 75), sets("Step-up", 3, 10, 75), sets("Inverted row", 3, 8, 75), sets("Bicycle crunch", 3, 16, 45)] };
      if (slot === 1) return { title: "Steady cardio", exercises: [cardio("Stationary bike, moderate", mins), cardio("Walking, brisk (6.4 km/h)", 10)] };
      return { title: "Interval cardio", exercises: [cardio("Walking, brisk (6.4 km/h)", 5), cardio("Stationary bike, vigorous", Math.min(20, 8 + week)), cardio("Walking, moderate (5 km/h)", 10)] };
    }
    case "pullup": {
      const best = st.best ?? 0;
      if (last) return { title: "Test: max pull-ups", test: true, exercises: [sets("Dead hang", 1, 20, 120, true), sets("Pull-up", 1, Math.max(1, best + 1), 180, false, true)] };
      if (best >= 1) {
        const reps = Math.max(1, Math.round(best * 0.6) + Math.floor(week / 2));
        return { title: week % 2 ? "Pull-up volume" : "Pull-ups + lowering", exercises: [sets("Pull-up", 5, reps, 120), sets("Negative pull-up", 3, 3, 120), sets("Inverted row", 3, 10, 90), hold("Dead hang", 2, 30 + 5 * week, 60)] };
      }
      if (week <= 2) return { title: "Hang and pull", exercises: [hold("Dead hang", 3, 15 + 5 * week, 60), sets("Scapular pull-up", 3, 8, 60), sets("Inverted row", 3, 5 + week, 90), sets("Negative pull-up", 3, 2 + week, 120)] };
      if (week <= 4) return { title: "Slow lowering", exercises: [sets("Negative pull-up", 4, week, 120), sets("Band-assisted pull-up", 3, 5, 90), sets("Inverted row", 3, 10, 90), hold("Dead hang", 2, 40, 60)] };
      return { title: "First pull-ups", exercises: [sets("Pull-up", 4, 1, 150), sets("Negative pull-up", 3, 5, 120), sets("Band-assisted pull-up", 3, 6, 90), hold("Dead hang", 2, 45, 60)] };
    }
    case "pushup50": {
      const best = Math.max(1, st.best ?? 10);
      // A test every two weeks and at the end.
      if (last || (i + 1) % (def.perWeek * 2) === 0) return { title: "Test: max push-ups", test: true, exercises: [sets("Push-up", 1, Math.max(best + 1, 2), 180, false, true)] };
      const move = best < 5 ? "Incline push-up" : "Push-up";
      const base = Math.max(2, best * (0.45 + 0.04 * (week - 1) + 0.02 * slot));
      const reps = [base, base * 1.1, base * 0.9, base, base];
      return { title: "Push-up sets", exercises: reps.map((r, j) => sets(move, 1, r, 60, false, j === reps.length - 1)) };
    }
    case "plank5": {
      const start = Math.max(5, st.best ?? 30);
      const goal = 300;
      const target = start + ((goal - start) * i) / Math.max(1, total - 1);
      if (last) return { title: "Test: 5-minute plank", test: true, exercises: [hold("Plank", 1, goal, 0)] };
      return { title: "Daily plank", exercises: [hold("Plank", 2, target / 3, 60), hold("Plank", 1, target, 0)] };
    }
    case "run5k": {
      const [run, walk, times] = RUN_WEEKS[Math.min(RUN_WEEKS.length - 1, week - 1)];
      const warm: [string, Record<string, string | number>, string, Record<string, string | number>] = ["Warm-up walk", {}, "{n} min", { n: 5 }];
      if (last)
        return {
          title: "5 km run",
          test: true,
          exercises: [cardio("Walking, brisk (6.4 km/h)", 5), cardio("Jogging (8 km/h)", 38)],
          rows: [warm, ["Run 5 km at an easy pace. Walking a bit is fine.", {}, "~{n} min", { n: 38 }]],
        };
      const ex = [cardio("Walking, brisk (6.4 km/h)", 5), cardio("Jogging, slow (6.4 km/h)", run * times)];
      if (walk) ex.push(cardio("Walking, moderate (5 km/h)", walk * times));
      const total = Math.round((run + walk) * times);
      return {
        title: "Run-walk",
        exercises: ex,
        rows: [warm, walk ? ["Run {run} min, walk {walk} min, {times} times", { run, walk, times }, "{n} min", { n: total }] : ["Run {run} min without stopping", { run }, "{n} min", { n: run }]],
      };
    }
    case "cali28":
      return caliWorkout(st.cali, i, total);
    case "kb28":
      return kbWorkout(st.kb?.kg ?? 12, i, total, def.perWeek);
    case "belly6":
      return bellyWorkout(i, total, def.perWeek);
    case "glutes": {
      const reps = week <= 2 ? 12 : week <= 4 ? 10 : 8;
      const n4 = week >= 3 ? 4 : 3;
      if (slot === 0) return { title: "Glutes A", exercises: [sets("Hip thrust", n4, reps, 90), sets("Bulgarian split squat", 3, reps, 90), sets("Dumbbell Romanian deadlift", 3, reps, 90), sets("Banded clamshell", 2, 15, 45)] };
      if (slot === 1) return { title: "Glutes B", exercises: [sets("Goblet squat", n4, reps, 90), sets("Step-up", 3, reps, 75), sets("Single-leg glute bridge", 3, 12, 60), sets("Banded monster walk", 2, 12, 45)] };
      return { title: "Glutes C", exercises: [sets("Hip thrust", n4, Math.max(6, reps - 2), 120), sets("Walking lunge", 3, 12, 90), sets("Single-leg Romanian deadlift", 3, 8, 75), sets("Glute bridge, paused", 2, 12, 60)] };
    }
  }
}

// ── Calisthenics ──

/** Sets of a path's current step, sized for how long the person has been on it. */
function step(c: CaliState, p: CaliPath, count: number, done: number, rest = 75) {
  const st = caliStep(c, p);
  const r = caliReps(c, p, done);
  return st.hold ? hold(st.name, count, r, rest) : sets(st.name, count, r, rest);
}

/** Workout `i` of Calisthenics · 28 days: push, pull, legs and skills, with a retest halfway and at the end. */
/** A kettlebell complex: every move in one group, so each round goes straight through and rests at the end. */
function kbWorkout(kg: number, i: number, total: number, perWeek: number): GoalWorkout {
  const d = kbDay(i, total, perWeek);
  const exercises = d.moves.map((m, j) => {
    const last = j === d.moves.length - 1;
    const ex = m.hold ? hold(m.name, d.rounds, m.reps, last ? d.rest : 0) : sets(m.name, d.rounds, m.reps, last ? d.rest : 0);
    const bodyweight = EXERCISE_BY_NAME.get(m.name)?.equipment === "Bodyweight";
    return { ...ex, group: "A", sets: ex.sets!.map((x) => ({ ...x, weightKg: bodyweight ? 0 : kg })) };
  });
  return {
    title: d.final ? "Final: the full complex" : d.complex.title,
    note: ["{rounds} rounds, moves back to back with no rest. Rest {min} min after each round. One-arm moves: the reps are for each side.", { rounds: d.rounds, min: Math.round(d.rest / 30) / 2 }],
    exercises,
  };
}

// ── Belly · 6 steps ──

/** Each week of the six steps: rounds, and seconds for the plank, mountain climbers and each side plank. */
export const BELLY_WEEKS = [
  { rounds: 1, plank: 30, climb: 30, side: 20 },
  { rounds: 2, plank: 30, climb: 30, side: 20 },
  { rounds: 2, plank: 40, climb: 40, side: 25 },
  { rounds: 3, plank: 45, climb: 45, side: 30 },
];

function bellyWorkout(i: number, total: number, perWeek: number): GoalWorkout {
  const last = i >= total - 1;
  const w = BELLY_WEEKS[Math.min(BELLY_WEEKS.length - 1, Math.floor(i / perWeek))];
  const n = w.rounds;
  // The first five go round by round with no rest between moves; the stretch comes once, at the end.
  const circuit = [
    hold("Plank", n, w.plank, 0),
    sets("Dead bug", n, 20, 0),
    sets("Glute bridge", n, 20, 0),
    hold("Mountain climber", n, w.climb, 0),
    hold("Side plank", n, w.side, n > 1 ? 60 : 30),
  ].map((e) => ({ ...e, group: "A" }));
  return {
    title: last ? "Final: 3 full rounds" : "Plank to stretch",
    note:
      n > 1
        ? ["{rounds} rounds in this order, moves back to back. Rest 1 min after each round, then stretch once at the end. Side plank: the time is for each side.", { rounds: n }]
        : ["One round in this order, moves back to back, then the stretch. Side plank: the time is for each side."],
    exercises: [...circuit, hold("Cobra stretch", 1, 60, 0)],
  };
}

function caliWorkout(c: CaliState | undefined, i: number, total: number): GoalWorkout {
  const cali = c ?? { equip: "floor", lv: Object.fromEntries(CALI_PATHS.map((p) => [p, 0])), since: Object.fromEntries(CALI_PATHS.map((p) => [p, 0])), test: { push: 5, pull: 0, squat: 15, plank: 30 }, first: { push: 5, pull: 0, squat: 15, plank: 30 } } as CaliState;
  const bar = cali.equip !== "floor";
  const halfway = Math.floor(total / 2) - 1;
  if (i === halfway || i === total - 1) {
    const t = cali.test;
    return {
      title: i === total - 1 ? "Final test" : "Halfway test",
      test: true,
      note: ["As many as you can of each, with good form. Rest 3 minutes between them."],
      exercises: [
        sets("Push-up", 1, Math.max(t.push + 1, 2), 180, false, true),
        ...(bar ? [sets("Pull-up", 1, Math.max(t.pull + 1, 1), 180, false, true)] : []),
        sets("Bodyweight squat", 1, Math.max(t.squat + 1, 5), 180, false, true),
        hold("Plank", 1, Math.max(t.plank + 10, 20), 0),
      ],
    };
  }
  const slot = i % 4;
  if (slot === 0) return { title: "Push day", exercises: [step(cali, "push", 4, i), step(cali, "dip", 3, i), step(cali, "hand", 3, i, 90), step(cali, "core", 2, i, 45)] };
  if (slot === 1)
    return {
      title: "Pull day",
      exercises: [step(cali, "pull", 4, i, 120), bar ? sets("Inverted row", 3, 10, 90) : hold("Superman hold", 3, 30, 45), step(cali, "core", 3, i, 45)],
    };
  if (slot === 2) return { title: "Leg day", exercises: [step(cali, "legs", 4, i, 90), sets("Single-leg glute bridge", 3, 12, 60), sets("Single-leg calf raise", 3, 15, 45), step(cali, "core", 2, i, 45)] };
  return { title: "Skills and core", exercises: [step(cali, "hand", 4, i, 90), step(cali, "core", 4, i, 60), step(cali, "push", 2, i), step(cali, "pull", 2, i, 120)] };
}

// ── How it's going ──

export interface GoalProgress {
  def: GoalDef;
  total: number;
  /** Day of the challenge today (1-based). */
  day: number;
  /** The planned length, and the length now that missed workouts have moved the plan later. */
  days: number;
  /** Workouts behind the plan before today. */
  behind: number;
  /** A workout is planned for today and not done yet. */
  due: boolean;
  /** A workout of the plan was finished today. */
  doneToday: boolean;
  complete: boolean;
  /** A day to take a progress photo: the first, halfway and last day. */
  photoDay: boolean;
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export function goalProgress(st: GoalState, sessions: WorkoutSession[], today: string): GoalProgress {
  const def = goalById(st.id)!;
  const total = totalWorkouts(def, st.days);
  const day = daysBetween(st.start, today) + 1;
  // Workouts that should have been started by the end of today.
  const expected = Math.min(total, Math.floor(((day - 1) * def.perWeek) / 7) + 1);
  const doneToday = sessions.some((s) => s.goal === st.id && s.endedAt && s.date === today);
  const behind = Math.max(0, expected - 1 - st.done + (doneToday ? 1 : 0));
  const complete = st.done >= total;
  const days = st.days + Math.ceil((behind * 7) / def.perWeek);
  const half = Math.ceil(st.days / 2);
  return {
    def,
    total,
    day: Math.max(1, day),
    days,
    behind,
    due: !complete && !doneToday && st.done < expected,
    doneToday,
    complete,
    photoDay: !complete && (day === 1 || day === half || day === days),
  };
}

/** Starting a challenge. */
export function startGoal(def: GoalDef, days: number, today: string, best?: number, cali?: CaliState, kb?: KbState): GoalState {
  return { id: def.id, start: today, days, done: 0, ...(def.ask ? { best: best ?? def.ask.start } : {}), ...(cali ? { cali } : {}), ...(kb ? { kb } : {}) };
}

/** After a workout of the plan: one more done, and the best so far from a test or a longer plank. */
export function advanceGoal(st: GoalState, session: WorkoutSession, today: string): GoalState {
  const def = goalById(st.id)!;
  const done = st.done + 1;
  let best = st.best;
  if (def.ask) {
    const move = def.id === "pullup" ? "Pull-up" : def.id === "pushup50" ? "Push-up" : "Plank";
    const reps = session.exercises.filter((e) => e.name === move).flatMap((e) => (e.sets ?? []).filter((x) => x.done).map((x) => x.reps));
    if (reps.length) best = Math.max(best ?? 0, ...reps);
  }
  const cali = st.cali ? advanceCali(st.cali, session.exercises, st.done, !!goalWorkout(def, st, st.done).test) : undefined;
  return { ...st, done, best, ...(cali ? { cali } : {}), ...(done >= totalWorkouts(def, st.days) ? { finished: today } : {}) };
}

/** The date the plan ends if every workout from here is on time. */
export const goalEnd = (st: GoalState, p: GoalProgress) => addDays(st.start, p.days - 1);

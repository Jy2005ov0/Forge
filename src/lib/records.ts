import { ALL_EXERCISES, EXERCISE_BY_NAME } from "../data/exercises";
import { t } from "../i18n";
import { fmtW, roundLoad } from "./units";
import type { SessionExercise, SetEntry, WorkoutSession } from "./types";

/** Estimated one-rep max (Epley). */
export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30));

export interface Best {
  exerciseId: string;
  name: string;
  weightKg: number;
  reps: number;
  e1rm: number;
  date: string;
}

const doneSets = (e: SessionExercise) => (e.sets ?? []).filter((s) => s.done && s.weightKg > 0 && s.reps > 0);

/** Heaviest estimated 1RM per exercise across finished workouts. */
export function personalRecords(sessions: WorkoutSession[]): Best[] {
  const best = new Map<string, Best>();
  for (const s of sessions) {
    if (!s.endedAt) continue;
    for (const e of s.exercises) {
      for (const set of doneSets(e)) {
        const est = e1rm(set.weightKg, set.reps);
        const cur = best.get(e.exerciseId);
        if (!cur || est > cur.e1rm) best.set(e.exerciseId, { exerciseId: e.exerciseId, name: e.name, weightKg: set.weightKg, reps: set.reps, e1rm: est, date: s.date });
      }
    }
  }
  return [...best.values()].sort((a, b) => b.date.localeCompare(a.date) || b.e1rm - a.e1rm);
}

/** The sets done for an exercise in the most recent finished workout that had it. */
/**
 * The lifts in this workout that beat the person's previous best (best set per lift). A lift done
 * for the first time isn't a record: there was nothing to beat.
 */
export function sessionRecords(sessions: WorkoutSession[], session: WorkoutSession): Best[] {
  const past = new Map(personalRecords(sessions.filter((s) => s.id !== session.id)).map((b) => [b.exerciseId, b.e1rm]));
  const mine = personalRecords([{ ...session, endedAt: session.endedAt ?? 1 }]);
  return mine.filter((b) => past.has(b.exerciseId) && b.e1rm > past.get(b.exerciseId)! + 0.01);
}

export function lastPerformance(sessions: WorkoutSession[], exerciseId: string, excludeSessionId?: string): { date: string; sets: SetEntry[] } | null {
  const sorted = sessions.filter((s) => s.endedAt && s.id !== excludeSessionId).sort((a, b) => b.startedAt - a.startedAt);
  for (const s of sorted) {
    const e = s.exercises.find((x) => x.exerciseId === exerciseId);
    if (e && doneSets(e).length) return { date: s.date, sets: doneSets(e) };
  }
  return null;
}

const LOWER = new Set(ALL_EXERCISES.filter((e) => /leg|glute|quad|hamstring/i.test(`${e.category} ${(e.muscles ?? []).join(" ")}`)).map((e) => e.id));

export interface Suggestion {
  weightKg: number;
  text: string;
}

/**
 * Progressive overload: if every set last time reached the top of the rep range, add weight
 * (2.5 kg upper body, 5 kg legs); otherwise keep the weight and aim for more reps.
 */
export function suggestNext(last: { sets: SetEntry[] } | null, targetReps: string | undefined, exerciseId: string): Suggestion | null {
  if (!last || !last.sets.length) return null;
  const top = Math.max(...last.sets.map((s) => s.weightKg));
  const topSets = last.sets.filter((s) => s.weightKg === top);
  const [lo, hi] = (targetReps ?? "8–12").split(/[–-]/).map((x) => parseInt(x, 10));
  const upper = Number.isFinite(hi) ? hi : lo || 10;
  if (topSets.every((s) => s.reps >= upper)) {
    const step = LOWER.has(exerciseId) ? 5 : 2.5;
    // In pounds the step is 5 lb (10 lb for legs), rounded to what plates make.
    const next = roundLoad(top + step, step);
    return { weightKg: next, text: t("Hit {reps} reps on every set last time — try {w}", { reps: upper, w: fmtW(next) }) };
  }
  const best = Math.max(...topSets.map((s) => s.reps));
  return { weightKg: top, text: t("Stay at {w} and aim for {reps}+ reps", { w: fmtW(top), reps: Math.min(upper, best + 1) }) };
}

/**
 * True when this set beats the person's previous best for the exercise — across past workouts
 * and the sets already done today, so a second set at the same weight isn't another "record".
 * The first time someone does a lift there is nothing to beat, so it isn't a record either.
 */
export function isNewRecord(sessions: WorkoutSession[], exerciseId: string, set: SetEntry, currentSessionId: string) {
  if (!set.done || set.weightKg <= 0 || set.reps <= 0) return false;
  const past = personalRecords(sessions.filter((s) => s.id !== currentSessionId)).find((b) => b.exerciseId === exerciseId);
  if (!past) return false;
  const today = sessions
    .find((s) => s.id === currentSessionId)
    ?.exercises.filter((e) => e.exerciseId === exerciseId)
    .flatMap((e) => doneSets(e))
    .reduce((m, x) => Math.max(m, e1rm(x.weightKg, x.reps)), 0) ?? 0;
  return e1rm(set.weightKg, set.reps) > Math.max(past.e1rm, today) + 0.01;
}

export interface RecordEvent {
  date: string;
  exerciseId: string;
  name: string;
  weightKg: number;
  reps: number;
  e1rm: number;
  /** The best before this one (null for the first time the lift was done). */
  previous: number | null;
}

/** Every time a lift's best went up, newest first (first attempts left out). */
export function recordTimeline(sessions: WorkoutSession[]): RecordEvent[] {
  const best = new Map<string, number>();
  const out: RecordEvent[] = [];
  const done = sessions.filter((s) => s.endedAt).sort((a, b) => a.startedAt - b.startedAt);
  for (const s of done) {
    for (const e of s.exercises) {
      let top: SetEntry | null = null;
      for (const set of doneSets(e)) if (!top || e1rm(set.weightKg, set.reps) > e1rm(top.weightKg, top.reps)) top = set;
      if (!top) continue;
      const est = e1rm(top.weightKg, top.reps);
      const prev = best.get(e.exerciseId);
      if (prev === undefined) best.set(e.exerciseId, est);
      else if (est > prev + 0.01) {
        out.push({ date: s.date, exerciseId: e.exerciseId, name: e.name, weightKg: top.weightKg, reps: top.reps, e1rm: est, previous: prev });
        best.set(e.exerciseId, est);
      }
    }
  }
  return out.reverse();
}

/**
 * A sensible first weight for a lift never done before: a share of body weight by equipment and
 * movement, scaled for training experience and sex, rounded to what a gym has. Light on purpose
 * (about 2–3 reps left in the tank for a beginner). Null for bodyweight moves.
 */
export function starterWeight(name: string, p: { weightKg: number; sex: "male" | "female"; experience?: string }): number | null {
  const info = EXERCISE_BY_NAME.get(name);
  if (!info || info.kind !== "strength" || !p.weightKg) return null;
  const eq = info.equipment ?? "";
  if (eq === "Bodyweight" || eq === "Equipment") return null;
  const n = name.toLowerCase();
  const legs = info.category === "Legs";
  const big = /squat|deadlift|leg press|hip thrust/.test(n);
  let share: number;
  if (eq === "Barbell") share = /deadlift|hip thrust/.test(n) ? 0.6 : /squat/.test(n) ? 0.5 : /bench/.test(n) ? 0.4 : /row/.test(n) ? 0.35 : /press/.test(n) ? 0.25 : 0.2;
  else if (eq === "Dumbbell" || eq === "Kettlebell") share = legs || big ? 0.15 : /press|row/.test(n) ? 0.12 : 0.06;
  else share = /leg press/.test(n) ? 0.9 : legs ? 0.35 : /pulldown|row|press|chest/.test(n) ? 0.3 : 0.15;
  const level = p.experience === "advanced" ? 1.8 : p.experience === "intermediate" ? 1.35 : 1;
  const kg = p.weightKg * share * level * (p.sex === "female" ? 0.65 : 1);
  const step = eq === "Dumbbell" || eq === "Kettlebell" ? 2 : 2.5;
  const rounded = Math.max(roundLoad(step, step), roundLoad(kg, step));
  return eq === "Barbell" ? Math.max(roundLoad(20, 2.5), rounded) : rounded;
}

/**
 * A planned day ready to clock in to: each lift starts at the weight progressive overload suggests
 * from last time (a light first weight for a lift never done), times `share` for a lighter day and
 * the training block's week (10% less on the deload, and the feedback's nudges).
 */
export function withStartWeights(
  exercises: SessionExercise[],
  sessions: WorkoutSession[],
  profile: { weightKg: number; sex: "male" | "female"; experience?: string },
  factor = 1,
) {
  return exercises.map((e) => {
    const next = suggestNext(lastPerformance(sessions, e.exerciseId), e.targetReps, e.exerciseId);
    const w = next ? next.weightKg : (starterWeight(e.name, profile) ?? 0);
    if (!w) return e;
    const kg = factor === 1 ? w : Math.max(0, roundLoad(w * factor));
    return { ...e, sets: e.sets?.map((x) => ({ ...x, weightKg: kg })) };
  });
}

import { EXERCISE_BY_NAME } from "../data/exercises";
import { addDays } from "./progress";
import { e1rm } from "./records";
import type { WorkoutSession } from "./types";

// Four stats from 0 to 100, worked out from what's been logged:
//  - Strength: best estimated 1-rep max for chest, back, legs and shoulders lifts against body
//    weight, over the last 120 days (so it fades slowly after a long break).
//  - Muscle: hard sets a week over the last 4 weeks.
//  - Endurance: cardio minutes over the last 4 weeks (runs, rides, classes…).
//  - Consistency: training days in the last 4 weeks, plus the week streak.

export type StatId = "strength" | "muscle" | "endurance" | "consistency";

export interface StatValue {
  id: StatId;
  value: number;
  /** Change against 7 days ago. */
  delta: number;
  /** The figure behind it, e.g. 42 sets a week. */
  detail: number;
}

/** Best e1RM as a multiple of body weight that counts as 100 for each group. */
export const STRENGTH_TARGETS: Record<string, number> = { Chest: 1.5, Back: 1.5, Legs: 2, Shoulders: 1 };
/** Hard sets a week that count as 100. */
export const MUSCLE_TARGET = 70;
/** Cardio minutes in 4 weeks that count as 100 (300 a week). */
export const ENDURANCE_TARGET = 1200;
/** Training days in 4 weeks that count as full marks for that part (4 a week). */
export const DAYS_TARGET = 16;

/** Body weight a bodyweight exercise moves, roughly (push-ups ≈ 65%). */
const BODY_SHARE = 0.65;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const DAY = 86_400_000;
const weekIndex = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Math.floor((Date.UTC(y, m - 1, d) / DAY + 3) / 7);
};

function compute(all: WorkoutSession[], today: string, bodyKg: number) {
  const done = all.filter((s) => s.endedAt && s.date <= today);
  const from28 = addDays(today, -27);
  const from120 = addDays(today, -119);
  const recent = done.filter((s) => s.date >= from28);

  // Strength
  const best = new Map<string, number>();
  for (const s of done) {
    if (s.date < from120) continue;
    for (const e of s.exercises) {
      if (e.kind !== "strength") continue;
      const info = EXERCISE_BY_NAME.get(e.name);
      const group = info?.category;
      if (!group || !(group in STRENGTH_TARGETS)) continue;
      const bw = info?.equipment === "Bodyweight";
      for (const set of e.sets ?? []) {
        if (!set.done || set.warmup || set.reps <= 0) continue;
        const load = set.weightKg + (bw ? bodyKg * BODY_SHARE : 0);
        if (load <= 0) continue;
        const est = e1rm(load, Math.min(set.reps, 30));
        if (est > (best.get(group) ?? 0)) best.set(group, est);
      }
    }
  }
  const groups = Object.keys(STRENGTH_TARGETS);
  const ratios = Object.fromEntries(groups.map((g) => [g, bodyKg > 0 ? (best.get(g) ?? 0) / bodyKg : 0]));
  const strength = clamp((100 * groups.reduce((a, g) => a + Math.min(1, ratios[g] / STRENGTH_TARGETS[g]), 0)) / groups.length);

  // Muscle
  let sets = 0;
  for (const s of recent)
    for (const e of s.exercises) if (e.kind === "strength") sets += (e.sets ?? []).filter((x) => x.done && !x.warmup && x.reps > 0).length;
  const weekly = sets / 4;
  const muscle = clamp(100 * Math.sqrt(Math.min(1, weekly / MUSCLE_TARGET)));

  // Endurance
  let minutes = 0;
  for (const s of recent) {
    const cardio = s.exercises.filter((e) => e.kind === "cardio").reduce((a, e) => a + (e.minutes ?? 0), 0);
    minutes += Math.max(cardio, s.movingS ? s.movingS / 60 : 0);
  }
  const endurance = clamp(100 * Math.sqrt(Math.min(1, minutes / ENDURANCE_TARGET)));

  // Consistency
  const days = new Set(recent.map((s) => s.date)).size;
  const weeks = new Set(done.map((s) => weekIndex(s.date)));
  const now = weekIndex(today);
  let streak = 0;
  for (let w = weeks.has(now) ? now : now - 1; weeks.has(w); w--) streak++;
  const consistency = clamp(70 * Math.min(1, days / DAYS_TARGET) + 30 * Math.min(1, streak / 12));

  return {
    values: { strength, muscle, endurance, consistency },
    details: { strength: Math.max(0, ...groups.map((g) => ratios[g])), muscle: Math.round(weekly), endurance: Math.round(minutes), consistency: days },
    ratios,
    streak,
  };
}

export const EARLY_WORKOUTS = 3;

/** The four stats today, how each moved over the last week, and an overall level. */
export function trainingStats(sessions: WorkoutSession[], today: string, bodyKg: number) {
  const now = compute(sessions, today, bodyKg);
  const before = compute(sessions, addDays(today, -7), bodyKg);
  const ids: StatId[] = ["strength", "muscle", "endurance", "consistency"];
  // A change over the week only means something once there was training before it: from nothing,
  // a single set would show as "+9".
  const weekAgo = addDays(today, -7);
  const hadHistory = sessions.some((s) => s.endedAt && s.date <= weekAgo);
  const stats: StatValue[] = ids.map((id) => ({ id, value: now.values[id], delta: hadHistory ? now.values[id] - before.values[id] : 0, detail: now.details[id] }));
  const level = Math.round(stats.reduce((a, s) => a + s.value, 0) / stats.length);
  const lowest = [...stats].sort((a, b) => a.value - b.value)[0];
  const workouts = sessions.filter((s) => s.endedAt).length;
  return {
    stats,
    level,
    levelDelta: hadHistory ? level - Math.round(ids.reduce((a, id) => a + before.values[id], 0) / ids.length) : 0,
    ratios: now.ratios,
    streak: now.streak,
    lowest: lowest.id,
    /** Fewer than 3 workouts: the numbers are a first estimate. */
    early: workouts < EARLY_WORKOUTS,
    workouts,
  };
}

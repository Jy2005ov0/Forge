import { allowed, equipmentOf, exerciseByName, poolFor, type Equipment, type MuscleGroup } from "../data/exercisePools";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { scheme } from "./fitness";
import { muscleHeat, type Region } from "./recovery";
import { weeklyVolume, type VolumeGroup } from "./volume";
import type { Profile, SessionExercise, WorkoutSession } from "./types";

// A workout built on the spot (like Fitbod): for the minutes you have and the equipment you have,
// from the muscles that are recovered and still short of their sets this week. Compound lifts
// first, then isolation work. "Another" reshuffles to different exercises.

export type Focus = "auto" | "full" | "push" | "pull" | "legs" | "upper" | "lower";

export const FOCUSES: { id: Focus; label: string; groups: MuscleGroup[] }[] = [
  { id: "auto", label: "Auto", groups: [] },
  { id: "full", label: "Full body", groups: ["quads", "chest", "back", "hamstrings", "shoulders", "core"] },
  { id: "push", label: "Push", groups: ["chest", "shoulders", "triceps"] },
  { id: "pull", label: "Pull", groups: ["back", "biceps", "forearms"] },
  { id: "legs", label: "Legs", groups: ["quads", "hamstrings", "glutes", "calves"] },
  { id: "upper", label: "Upper body", groups: ["chest", "back", "shoulders", "biceps", "triceps"] },
  { id: "lower", label: "Lower body", groups: ["quads", "glutes", "hamstrings", "calves", "core"] },
];

// The body regions behind each plan muscle group, and its weekly-volume group.
const REGIONS: Record<MuscleGroup, Region[]> = {
  chest: ["chest"],
  back: ["lats", "midBack"],
  shoulders: ["sideDelts", "rearDelts", "frontDelts"],
  biceps: ["biceps"],
  triceps: ["triceps"],
  quads: ["quads"],
  hamstrings: ["hamstrings"],
  glutes: ["glutes"],
  calves: ["calves"],
  core: ["abs", "obliques"],
  forearms: ["forearms"],
};
const VOLUME: Partial<Record<MuscleGroup, VolumeGroup>> = {
  chest: "chest",
  back: "back",
  shoulders: "delts",
  biceps: "biceps",
  triceps: "triceps",
  quads: "quads",
  hamstrings: "hamstrings",
  glutes: "glutes",
  calves: "calves",
  core: "abs",
};
const BIG: MuscleGroup[] = ["quads", "back", "chest", "hamstrings", "glutes", "shoulders"];

export interface SmartWorkout {
  title: string;
  groups: MuscleGroup[];
  exercises: { name: string; group: MuscleGroup; sets: number; reps: string; restSec: number }[];
  minutes: number;
}

/** A small seeded random, so "Another" gives a new mix but the same seed gives the same workout. */
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

export function smartWorkout(opts: {
  profile: Pick<Profile, "goal" | "experience" | "equipment">;
  sessions: WorkoutSession[];
  minutes: number;
  focus: Focus;
  seed?: number;
  now?: number;
}): SmartWorkout {
  const now = opts.now ?? Date.now();
  const heat = new Map(muscleHeat(opts.sessions, now).map((m) => [m.id, m.heat]));
  const volume = new Map(weeklyVolume(opts.sessions, now).map((v) => [v.id, v]));
  const random = rng(opts.seed ?? 1);
  const where: Equipment = opts.profile.equipment ?? "gym";

  // How ready and how needed each group is: cool muscles short of their weekly sets come first.
  const score = (g: MuscleGroup) => {
    const hot = Math.max(...REGIONS[g].map((r) => heat.get(r) ?? 0));
    const v = VOLUME[g] ? volume.get(VOLUME[g]!) : undefined;
    const need = v ? Math.max(0, v.range[0] - v.sets) / Math.max(1, v.range[0]) : 0;
    return (1 - Math.min(1, hot)) * 2 + need + (BIG.includes(g) ? 0.3 : 0) + random() * 0.15;
  };
  const focus = opts.focus === "auto" ? null : FOCUSES.find((f) => f.id === opts.focus)!;
  const candidates = (focus ? focus.groups : (Object.keys(REGIONS) as MuscleGroup[]).filter((g) => g !== "forearms"))
    // Too hot to train hard: leave it out (unless the person asked for it).
    .filter((g) => focus || Math.max(...REGIONS[g].map((r) => heat.get(r) ?? 0)) < 0.6);
  const ranked = [...candidates].sort((a, b) => score(b) - score(a));

  // About 8 minutes an exercise (sets, rest and moving between stations).
  const count = Math.max(3, Math.min(9, Math.round(opts.minutes / 8)));
  const groups = focus ? ranked : ranked.slice(0, count <= 4 ? 2 : count <= 6 ? 3 : 4);
  // Big groups get two exercises (a compound and an isolation) when there's time.
  const want: { group: MuscleGroup; compound: boolean }[] = [];
  for (const g of groups) want.push({ group: g, compound: g !== "calves" && g !== "core" && g !== "biceps" && g !== "forearms" });
  for (const g of groups) if (want.length < count && BIG.includes(g)) want.push({ group: g, compound: false });
  for (let i = 0; want.length < count && i < groups.length * 2; i++) want.push({ group: groups[i % groups.length], compound: false });

  const used = new Set<string>();
  const exercises: SmartWorkout["exercises"] = [];
  for (const w of want.sort((a, b) => Number(b.compound) - Number(a.compound))) {
    const pool = poolFor(w.group).filter((e) => !used.has(e.name) && allowed(where, exerciseByName(e.name)!) && EXERCISE_BY_NAME.has(e.name));
    // Use the place: at a gym, barbells, cables and machines before dumbbells, and bands or
    // bodyweight only when nothing else fits.
    const rank = (name: string) => {
      const need = equipmentOf(exerciseByName(name)!);
      return need === where ? 0 : need === "dumbbells" ? 1 : 2;
    };
    const bestRank = Math.min(3, ...pool.map((e) => rank(e.name)));
    const here = pool.filter((e) => rank(e.name) === bestRank);
    const fit = here.filter((e) => e.compound === w.compound);
    // Mostly the well-known staples, now and then something new.
    const staples = (fit.length ? fit : here).filter((e) => e.staple);
    const from = staples.length && random() < 0.8 ? staples : fit.length ? fit.slice(0, 25) : here.slice(0, 25);
    const pick = from[Math.floor(random() * from.length)];
    if (!pick) continue;
    used.add(pick.name);
    const s = scheme(opts.profile.goal, opts.profile.experience, pick.compound);
    exercises.push({ name: pick.name, group: w.group, sets: s.sets, reps: s.reps, restSec: s.restSec });
  }
  const minutes = Math.round(exercises.reduce((a, e) => a + e.sets * (0.75 + e.restSec / 60), 0) + 6);
  return { title: focus ? focus.label : "Smart workout", groups, exercises, minutes };
}

/** The workout as exercises to clock in with. */
export function sessionFromSmart(w: SmartWorkout): SessionExercise[] {
  return w.exercises.map((e, i) => {
    const ex = EXERCISE_BY_NAME.get(e.name);
    return {
      id: `${Date.now()}-${i}`,
      exerciseId: ex?.id ?? e.name,
      name: e.name,
      kind: "strength",
      met: ex?.met ?? 5,
      targetReps: e.reps,
      restSec: e.restSec,
      sets: Array.from({ length: e.sets }, () => ({ reps: parseInt(e.reps, 10) || 10, weightKg: 0, done: false })),
    };
  });
}

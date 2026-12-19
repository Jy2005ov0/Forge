import { EXERCISE_BY_NAME } from "../data/exercises";
import type { WorkoutSession } from "./types";

// Muscle heat: how hard each muscle was worked recently and how far it has cooled down (recovered).
// Every finished working set adds heat to the muscles of its exercise (the main muscle fully, the
// helpers half), and heat fades in a straight line over the muscle's recovery time: about three
// days for big muscles, two for small ones. Warm-up sets and cardio don't count.

export type Region =
  | "chest"
  | "frontDelts"
  | "sideDelts"
  | "rearDelts"
  | "biceps"
  | "triceps"
  | "forearms"
  | "abs"
  | "obliques"
  | "quads"
  | "adductors"
  | "hamstrings"
  | "glutes"
  | "calves"
  | "lats"
  | "traps"
  | "midBack"
  | "lowerBack";

export const REGIONS: { id: Region; label: string; hours: number }[] = [
  { id: "chest", label: "Chest", hours: 72 },
  { id: "frontDelts", label: "Front delts", hours: 48 },
  { id: "sideDelts", label: "Side delts", hours: 48 },
  { id: "rearDelts", label: "Rear delts", hours: 48 },
  { id: "biceps", label: "Biceps", hours: 48 },
  { id: "triceps", label: "Triceps", hours: 48 },
  { id: "forearms", label: "Forearms", hours: 36 },
  { id: "abs", label: "Abs", hours: 36 },
  { id: "obliques", label: "Obliques", hours: 36 },
  { id: "quads", label: "Quads", hours: 72 },
  { id: "adductors", label: "Adductors", hours: 48 },
  { id: "hamstrings", label: "Hamstrings", hours: 72 },
  { id: "glutes", label: "Glutes", hours: 72 },
  { id: "calves", label: "Calves", hours: 36 },
  { id: "lats", label: "Lats", hours: 72 },
  { id: "traps", label: "Traps", hours: 48 },
  { id: "midBack", label: "Mid back", hours: 60 },
  { id: "lowerBack", label: "Lower back", hours: 72 },
];
const HOURS = Object.fromEntries(REGIONS.map((r) => [r.id, r.hours])) as Record<Region, number>;

/** The body regions a muscle name from the exercise list belongs to. */
export function regionsOf(muscle: string): Region[] {
  const m = muscle.toLowerCase();
  if (/rotator|infraspinatus|external rotators|rear delt/.test(m)) return ["rearDelts"];
  if (/side delt/.test(m)) return ["sideDelts"];
  if (/front & side/.test(m)) return ["frontDelts", "sideDelts"];
  if (/front delt/.test(m)) return ["frontDelts"];
  if (/^(delts|shoulders)$/.test(m)) return ["frontDelts", "sideDelts"];
  if (/chest/.test(m)) return ["chest"];
  if (/biceps|brachialis/.test(m)) return ["biceps"];
  if (/triceps/.test(m)) return ["triceps"];
  if (/forearm|brachioradialis|grip/.test(m)) return ["forearms"];
  if (/oblique/.test(m)) return ["obliques"];
  if (/abs|abdominals|core|hip flexors/.test(m)) return ["abs"];
  if (/quad|^legs$/.test(m)) return ["quads"];
  if (/adductor/.test(m)) return ["adductors"];
  if (/abductor|glute|hips/.test(m)) return ["glutes"];
  if (/hamstring/.test(m)) return ["hamstrings"];
  if (/calves|soleus|tibialis/.test(m)) return ["calves"];
  if (/trap|neck/.test(m)) return ["traps"];
  if (/lower back|spinal erectors/.test(m)) return ["lowerBack"];
  if (/mid(dle)? back|upper back|rhomboid|thoracic/.test(m)) return ["midBack"];
  if (/lats|teres|^back$/.test(m)) return ["lats"];
  if (/full body/.test(m)) return ["quads", "glutes", "chest", "lats", "frontDelts", "abs"];
  return [];
}

export interface MuscleHeat {
  id: Region;
  label: string;
  /** 0 = fully recovered (cool), 1 or more = just worked hard (hot). */
  heat: number;
  /** 0–100: how recovered the muscle is. */
  recovered: number;
  /** 0–100: how much it was trained in the workouts it's still recovering from (100 = a full workout, about 8 hard sets). */
  trained: number;
  /** Hours until it's 90% recovered (0 when it already is). */
  readyIn: number;
}

// Eight hard sets for a muscle make it fully "hot".
const SETS_FOR_FULL_HEAT = 8;

/** The heat of every region at `now`, from the finished workouts of the last few days. */
export function muscleHeat(sessions: WorkoutSession[], now = Date.now()): MuscleHeat[] {
  const load = new Map<Region, { sets: number; at: number }[]>();
  for (const s of sessions) {
    const at = s.endedAt ?? s.startedAt;
    if (!at || now - at > 4 * 86_400_000 || at > now) continue;
    for (const e of s.exercises) {
      if (e.kind === "cardio") continue;
      const done = (e.sets ?? []).filter((x) => x.done && !x.warmup).length;
      if (!done) continue;
      const muscles = EXERCISE_BY_NAME.get(e.name)?.muscles ?? [];
      const seen = new Set<Region>();
      muscles.forEach((m, i) => {
        for (const r of regionsOf(m)) {
          if (seen.has(r)) continue;
          seen.add(r);
          const list = load.get(r) ?? [];
          list.push({ sets: done * (i === 0 ? 1 : 0.5), at });
          load.set(r, list);
        }
      });
    }
  }
  return REGIONS.map(({ id, label }) => {
    const window = HOURS[id];
    const parts = load.get(id) ?? [];
    const heatAt = (t: number) =>
      parts.reduce((a, p) => a + (p.sets / SETS_FOR_FULL_HEAT) * Math.max(0, 1 - (t - p.at) / 3_600_000 / window), 0);
    const heat = heatAt(now);
    // The work itself, not how much of it is left: the hard sets it's still recovering from.
    const dose = parts.reduce((a, p) => a + (now - p.at < window * 3_600_000 ? p.sets / SETS_FOR_FULL_HEAT : 0), 0);
    const trained = Math.round(Math.min(1, dose) * 100);
    const recovered = Math.round(Math.max(0, Math.min(100, 100 - heat * 100)));
    // Step forward an hour at a time until it's 90% recovered.
    let readyIn = 0;
    if (recovered < 90) while (readyIn < window && heatAt(now + readyIn * 3_600_000) > 0.1) readyIn++;
    return { id, label, heat, recovered, trained, readyIn };
  });
}

/** Heat to a colour step: cool (ready), warm, hot. */
export const heatLevel = (h: number): 0 | 1 | 2 | 3 => (h < 0.1 ? 0 : h < 0.35 ? 1 : h < 0.7 ? 2 : 3);

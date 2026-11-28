import { EXERCISE_BY_NAME } from "../data/exercises";
import { regionsOf, type Region } from "./recovery";
import type { WorkoutSession } from "./types";

// Hard sets per muscle in the last 7 days, against the ranges most lifters grow on (from the
// hypertrophy research behind apps like RP Hypertrophy: roughly 10–20 sets a week for big muscles,
// fewer for muscles that pressing and pulling already train). The main muscle of an exercise gets
// a full set, the muscles that help get half. Warm-ups don't count.

export type VolumeGroup = "chest" | "back" | "delts" | "frontDelts" | "biceps" | "triceps" | "quads" | "hamstrings" | "glutes" | "calves" | "abs" | "traps";

export const VOLUME_GROUPS: { id: VolumeGroup; label: string; regions: Region[]; range: [number, number] }[] = [
  { id: "chest", label: "Chest", regions: ["chest"], range: [10, 20] },
  { id: "back", label: "Back", regions: ["lats", "midBack"], range: [10, 20] },
  { id: "delts", label: "Side & rear delts", regions: ["sideDelts", "rearDelts"], range: [8, 22] },
  { id: "frontDelts", label: "Front delts", regions: ["frontDelts"], range: [0, 12] },
  { id: "biceps", label: "Biceps", regions: ["biceps"], range: [8, 20] },
  { id: "triceps", label: "Triceps", regions: ["triceps"], range: [6, 18] },
  { id: "quads", label: "Quads", regions: ["quads"], range: [8, 18] },
  { id: "hamstrings", label: "Hamstrings", regions: ["hamstrings"], range: [6, 16] },
  { id: "glutes", label: "Glutes", regions: ["glutes"], range: [4, 16] },
  { id: "calves", label: "Calves", regions: ["calves"], range: [8, 16] },
  { id: "abs", label: "Abs", regions: ["abs", "obliques"], range: [0, 16] },
  { id: "traps", label: "Traps", regions: ["traps"], range: [0, 12] },
];

export interface WeeklyVolume {
  id: VolumeGroup;
  label: string;
  sets: number;
  range: [number, number];
  status: "low" | "good" | "high";
}

export function weeklyVolume(sessions: WorkoutSession[], now = Date.now()): WeeklyVolume[] {
  const byRegion = new Map<Region, number>();
  for (const s of sessions) {
    const at = s.endedAt ?? s.startedAt;
    if (!at || at > now || now - at > 7 * 86_400_000) continue;
    for (const e of s.exercises) {
      if (e.kind === "cardio") continue;
      const done = (e.sets ?? []).filter((x) => x.done && !x.warmup).length;
      if (!done) continue;
      const seen = new Set<Region>();
      (EXERCISE_BY_NAME.get(e.name)?.muscles ?? []).forEach((m, i) => {
        for (const r of regionsOf(m)) {
          if (seen.has(r)) continue;
          seen.add(r);
          byRegion.set(r, (byRegion.get(r) ?? 0) + done * (i === 0 ? 1 : 0.5));
        }
      });
    }
  }
  return VOLUME_GROUPS.map((g) => {
    // A group's sets: its busiest region (lats and mid back are mostly the same rows and pull-downs).
    const sets = Math.round(Math.max(0, ...g.regions.map((r) => byRegion.get(r) ?? 0)) * 2) / 2;
    const status = sets < g.range[0] ? "low" : sets > g.range[1] ? "high" : "good";
    return { id: g.id, label: g.label, sets, range: g.range, status };
  });
}

import { addDays } from "./progress";
import type { DayStats, WorkoutSession } from "./types";

// "Ready to train?" from what the app already knows: last night's sleep, the morning check-in's
// energy and mood, resting heart rate against the person's usual (from a watch or band), and how
// many days in a row they've trained. Advice, not a rule: the person decides.

export type Readiness = { level: "go" | "easy" | "rest"; score: number; reasons: string[] };

export function readiness(days: DayStats[], sessions: WorkoutSession[], today: string): Readiness | null {
  const d = days.find((x) => x.id === today);
  const reasons: string[] = [];
  let score = 100;
  let signals = 0;
  if (d?.sleepH !== undefined) {
    signals++;
    if (d.sleepH < 5) (score -= 40), reasons.push("short sleep");
    else if (d.sleepH < 6) (score -= 31), reasons.push("short sleep");
  }
  if (d?.energy !== undefined) {
    signals++;
    if (d.energy <= 1) (score -= 35), reasons.push("low energy");
    else if (d.energy <= 2) (score -= 25), reasons.push("low energy");
  }
  if (d?.mood !== undefined) {
    signals++;
    if (d.mood <= 2) (score -= 10), reasons.push("low mood");
  }
  if (d?.restingHr) {
    const usual = days.filter((x) => x.id < today && x.id >= addDays(today, -21) && x.restingHr).map((x) => x.restingHr!);
    if (usual.length >= 4) {
      signals++;
      const base = usual.reduce((a, b) => a + b, 0) / usual.length;
      if (d.restingHr >= base + 7) (score -= 25), reasons.push("resting heart rate up");
      else if (d.restingHr >= base + 4) (score -= 12), reasons.push("resting heart rate up");
    }
  }
  if (!signals) return null;
  // Three or more days in a row of training before today.
  let streak = 0;
  while (streak < 7 && sessions.some((s) => s.endedAt && s.date === addDays(today, -(streak + 1)))) streak++;
  if (streak >= 3) (score -= 15), reasons.push("no rest day in a while");
  score = Math.max(0, score);
  return { level: score >= 70 ? "go" : score >= 45 ? "easy" : "rest", score, reasons: [...new Set(reasons)] };
}

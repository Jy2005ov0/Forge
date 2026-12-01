import { cardioPoints } from "./hrZones";
import { targets } from "./nutrition";
import { addDays } from "./progress";
import { personalRecords } from "./records";
import type { AppState } from "./store";

export interface WeekRecap {
  from: string;
  to: string;
  workouts: number;
  minutes: number;
  kcalBurned: number;
  /** Lifts heavier than ever before this week (estimated one-rep max). */
  records: { name: string; weightKg: number; reps: number }[];
  /** Days protein reached the target, of the days food was logged. */
  proteinDays: number;
  daysLogged: number;
  /** Weight now and the change over the week (both null without two weigh-ins). */
  weightKg: number | null;
  weightChange: number | null;
  avgSteps: number | null;
  cardio: number;
}

/** The last seven days for the recap card. */
export function weekRecap(s: Pick<AppState, "sessions" | "log" | "days" | "weights" | "profile">, today: string): WeekRecap {
  const from = addDays(today, -6);
  const inWeek = (d: string) => d >= from && d <= today;
  const done = s.sessions.filter((x) => x.endedAt && inWeek(x.date));

  // Records: this week's best set per lift beat everything before the week.
  const before = new Map(personalRecords(s.sessions.filter((x) => x.date < from)).map((b) => [b.exerciseId, b.e1rm]));
  const records = personalRecords(done)
    .filter((b) => before.has(b.exerciseId) && b.e1rm > before.get(b.exerciseId)! + 0.01)
    .sort((a, b) => b.e1rm / before.get(b.exerciseId)! - a.e1rm / before.get(a.exerciseId)!)
    .map((b) => ({ name: b.name, weightKg: b.weightKg, reps: b.reps }));

  const tg = targets(s.profile);
  const byDay = new Map<string, number>();
  for (const e of s.log) if (inWeek(e.date)) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.nutrients.protein);
  const proteinDays = [...byDay.values()].filter((p) => p >= tg.protein * 0.95).length;

  const weights = s.weights.filter((w) => w.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const last = weights[weights.length - 1];
  const start = [...weights].reverse().find((w) => w.date < from) ?? weights.find((w) => inWeek(w.date));
  const steps = s.days.filter((d) => inWeek(d.id) && (d.steps ?? 0) > 0).map((d) => d.steps!);

  return {
    from,
    to: today,
    workouts: done.length,
    minutes: Math.round(done.reduce((a, x) => a + (x.endedAt! - x.startedAt) / 60000, 0)),
    kcalBurned: Math.round(done.reduce((a, x) => a + x.kcal, 0)),
    records,
    proteinDays,
    daysLogged: byDay.size,
    weightKg: last?.kg ?? null,
    weightChange: last && start && start.id !== last.id ? Math.round((last.kg - start.kg) * 10) / 10 : null,
    avgSteps: steps.length ? Math.round(steps.reduce((a, b) => a + b, 0) / steps.length) : null,
    cardio: cardioPoints(s.sessions, from, today),
  };
}

/** The day a recap ends: on a Monday that's yesterday (the week just finished), otherwise today. */
export function recapEnd(today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(y, m - 1, d).getDay() === 1 ? addDays(today, -1) : today;
}

/** Whether the week is worth a recap (something happened). */
export const recapWorthy = (r: WeekRecap) => r.workouts > 0 || r.daysLogged >= 3;

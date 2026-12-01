import { describe, expect, it } from "vitest";
import { recapEnd, weekRecap } from "./recap";
import { DEFAULT_PROFILE } from "./store";
import { ZERO } from "./nutrition";
import type { WorkoutSession } from "./types";

const day = (k: string) => new Date(`${k}T10:00:00`).getTime();
const bench = (date: string, kg: number, reps = 5): WorkoutSession => ({
  id: date,
  date,
  title: "Push",
  startedAt: day(date),
  endedAt: day(date) + 45 * 60000,
  kcal: 300,
  exercises: [{ id: "b", exerciseId: "bench", name: "Bench press", kind: "strength", met: 5, sets: [{ reps, weightKg: kg, done: true }] }],
});

describe("weekly recap", () => {
  it("counts the week's workouts, new records, protein days and weight change", () => {
    const today = "2026-12-06";
    const s = {
      profile: { ...DEFAULT_PROFILE, weightKg: 70 },
      sessions: [bench("2026-11-20", 60), bench("2026-12-02", 65), bench("2026-12-05", 62.5)],
      log: [
        { id: "1", date: "2026-12-05", meal: "lunch" as const, name: "Chicken", grams: 500, nutrients: { ...ZERO, protein: 200 }, source: "db" as const, createdAt: 0 },
        { id: "2", date: "2026-12-04", meal: "lunch" as const, name: "Rice", grams: 200, nutrients: { ...ZERO, protein: 5 }, source: "db" as const, createdAt: 0 },
      ],
      days: [{ id: "2026-12-05", waterMl: 0, steps: 8000 }, { id: "2026-12-06", waterMl: 0, steps: 12000 }],
      weights: [
        { id: "a", date: "2026-11-28", kg: 71, createdAt: 0 },
        { id: "b", date: "2026-12-06", kg: 70.4, createdAt: 0 },
      ],
    };
    const r = weekRecap(s, today);
    expect(r.from).toBe("2026-11-30");
    expect(r.workouts).toBe(2);
    expect(r.minutes).toBe(90);
    expect(r.kcalBurned).toBe(600);
    expect(r.records).toEqual([{ name: "Bench press", weightKg: 65, reps: 5 }]);
    expect(r.daysLogged).toBe(2);
    expect(r.proteinDays).toBe(1);
    expect(r.weightKg).toBe(70.4);
    expect(r.weightChange).toBe(-0.6);
    expect(r.avgSteps).toBe(10000);
  });
  it("has no records or weight change in a first week", () => {
    const r = weekRecap({ profile: DEFAULT_PROFILE, sessions: [bench("2026-12-05", 60)], log: [], days: [], weights: [] }, "2026-12-06");
    expect(r.records).toEqual([]);
    expect(r.weightChange).toBeNull();
    expect(r.weightKg).toBeNull();
  });
  it("on a Monday the recap is the week that just ended, not today", () => {
    expect(recapEnd("2026-12-07")).toBe("2026-12-06"); // Monday → Sunday
    expect(recapEnd("2026-12-06")).toBe("2026-12-06"); // Sunday
    expect(recapEnd("2026-12-01")).toBe("2026-12-01"); // Tuesday
  });
});

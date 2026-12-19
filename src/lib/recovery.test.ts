import { describe, expect, it } from "vitest";
import { heatLevel, muscleHeat, regionsOf } from "./recovery";
import type { WorkoutSession } from "./types";

const H = 3_600_000;
const now = Date.UTC(2026, 10, 28, 12);
const session = (hoursAgo: number, name: string, sets: number, extra: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id: `${name}-${hoursAgo}`,
  date: "2026-11-28",
  title: "Workout",
  startedAt: now - (hoursAgo + 1) * H,
  endedAt: now - hoursAgo * H,
  kcal: 0,
  exercises: [{ id: "x", exerciseId: name, name, kind: "strength", met: 5, sets: Array.from({ length: sets }, () => ({ reps: 8, weightKg: 60, done: true })) }],
  ...extra,
});
const of = (list: ReturnType<typeof muscleHeat>, id: string) => list.find((m) => m.id === id)!;

describe("muscle heat", () => {
  it("maps the exercise list's muscle names to body regions", () => {
    expect(regionsOf("Upper chest")).toEqual(["chest"]);
    expect(regionsOf("Rear delts")).toEqual(["rearDelts"]);
    expect(regionsOf("Shoulders")).toEqual(["frontDelts", "sideDelts"]);
    expect(regionsOf("Mid back")).toEqual(["midBack"]);
    expect(regionsOf("Lower back")).toEqual(["lowerBack"]);
    expect(regionsOf("Biceps (long head)")).toEqual(["biceps"]);
  });

  it("heats the main muscle fully and helpers half, and cools them over their recovery time", () => {
    const fresh = muscleHeat([session(1, "Barbell bench press", 8)], now);
    expect(of(fresh, "chest").heat).toBeGreaterThan(0.95);
    expect(of(fresh, "triceps").heat).toBeCloseTo(0.49, 1);
    expect(heatLevel(of(fresh, "chest").heat)).toBe(3);
    expect(of(fresh, "quads").heat).toBe(0);
    // How much it was trained: 8 hard sets is a full workout for the chest, the triceps helped (half).
    expect(of(fresh, "chest").trained).toBe(100);
    expect(of(fresh, "triceps").trained).toBe(50);
    expect(of(fresh, "quads").trained).toBe(0);
    // A day and a half later the chest (3-day muscle) is about half recovered…
    const later = muscleHeat([session(37, "Barbell bench press", 8)], now);
    expect(of(later, "chest").recovered).toBeGreaterThan(40);
    expect(of(later, "chest").recovered).toBeLessThan(60);
    expect(of(later, "chest").readyIn).toBeGreaterThan(20);
    // …but how much it was trained stays what it was.
    expect(of(later, "chest").trained).toBe(100);
    expect(of(muscleHeat([session(1, "Barbell bench press", 4)], now), "chest").trained).toBe(50);
    expect(of(muscleHeat([session(1, "Barbell bench press", 16)], now), "chest").trained).toBe(100);
    // …and after three days it's cool again.
    expect(of(muscleHeat([session(73, "Barbell bench press", 8)], now), "chest").heat).toBe(0);
  });

  it("ignores warm-ups, unfinished sets, cardio and future or old workouts", () => {
    const s = session(2, "Barbell bench press", 0);
    s.exercises[0].sets = [
      { reps: 10, weightKg: 20, done: true, warmup: true },
      { reps: 8, weightKg: 60, done: false },
    ];
    expect(of(muscleHeat([s], now), "chest").heat).toBe(0);
    expect(of(muscleHeat([session(-2, "Barbell bench press", 8)], now), "chest").heat).toBe(0);
    expect(of(muscleHeat([session(120, "Barbell bench press", 8)], now), "chest").heat).toBe(0);
  });
});

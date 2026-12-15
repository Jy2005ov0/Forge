import { describe, expect, it } from "vitest";
import { addDays } from "./progress";
import { trainingStats } from "./stats";
import type { WorkoutSession } from "./types";

const TODAY = "2026-12-14";
const lift = (name: string, weightKg: number, reps: number, sets = 3, warmup = false) => ({
  id: name,
  exerciseId: name,
  name,
  kind: "strength" as const,
  met: 6,
  sets: Array.from({ length: sets }, () => ({ reps, weightKg, done: true, warmup })),
});
const session = (daysAgo: number, exercises: WorkoutSession["exercises"], extra: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id: `s${daysAgo}-${Math.random()}`,
  date: addDays(TODAY, -daysAgo),
  title: "W",
  startedAt: 1,
  endedAt: 2,
  exercises,
  kcal: 0,
  ...extra,
});
const get = (r: ReturnType<typeof trainingStats>, id: string) => r.stats.find((s) => s.id === id)!;

describe("training stats", () => {
  it("is all zero with nothing logged", () => {
    const r = trainingStats([], TODAY, 70);
    expect(r.level).toBe(0);
    expect(r.stats.every((s) => s.value === 0 && s.delta === 0)).toBe(true);
  });

  it("scores strength against body weight, and caps each group at 100", () => {
    // Bench 105 kg × 1 = 1.5× of 70 kg → chest full; nothing else → 25.
    const r = trainingStats([session(1, [lift("Barbell bench press", 105, 1, 1)])], TODAY, 70);
    expect(get(r, "strength").value).toBe(25);
    const heavier = trainingStats([session(1, [lift("Barbell bench press", 200, 1, 1)])], TODAY, 70);
    expect(get(heavier, "strength").value).toBe(25);
    // Lighter person, same lift: stronger for their size.
    expect(get(trainingStats([session(1, [lift("Barbell bench press", 60, 1, 1)])], TODAY, 50), "strength").value).toBeGreaterThan(
      get(trainingStats([session(1, [lift("Barbell bench press", 60, 1, 1)])], TODAY, 90), "strength").value,
    );
  });

  it("counts bodyweight exercises and ignores warm-ups and old lifts", () => {
    expect(get(trainingStats([session(1, [lift("Push-up", 0, 20)])], TODAY, 70), "strength").value).toBeGreaterThan(0);
    expect(get(trainingStats([session(1, [lift("Barbell bench press", 100, 5, 3, true)])], TODAY, 70), "strength").value).toBe(0);
    expect(get(trainingStats([session(200, [lift("Barbell bench press", 100, 5)])], TODAY, 70), "strength").value).toBe(0);
  });

  it("muscle comes from hard sets a week over 4 weeks", () => {
    // 70 sets a week for 4 weeks = 100.
    const full = [0, 7, 14, 21].map((d) => session(d, [lift("Barbell row", 50, 10, 70)]));
    expect(get(trainingStats(full, TODAY, 70), "muscle").value).toBe(100);
    const r = trainingStats([session(2, [lift("Barbell row", 50, 10, 28)])], TODAY, 70);
    expect(get(r, "muscle").detail).toBe(7);
    expect(get(r, "muscle").value).toBe(32); // √(7/70)
  });

  it("endurance counts cardio minutes and GPS runs", () => {
    const cardio = { id: "c", exerciseId: "c", name: "Cycling", kind: "cardio" as const, met: 7, minutes: 300 };
    expect(get(trainingStats([session(3, [cardio])], TODAY, 70), "endurance").value).toBe(50); // √(300/1200)
    const run = session(3, [], { movingS: 1200 * 60 });
    expect(get(trainingStats([run], TODAY, 70), "endurance").value).toBe(100);
  });

  it("consistency rewards training days and the week streak; the delta compares with a week ago", () => {
    const sessions = Array.from({ length: 16 }, (_, i) => session(Math.floor((i * 27) / 15), [lift("Back squat", 60, 5)]));
    const r = trainingStats(sessions, TODAY, 70);
    expect(get(r, "consistency").value).toBeGreaterThanOrEqual(70);
    // A first workout shows no "+N" (there's nothing to compare with) and is marked as an early estimate.
    const fresh = trainingStats([session(0, [lift("Back squat", 60, 5)])], TODAY, 70);
    expect(get(fresh, "consistency").delta).toBe(0);
    expect(fresh.levelDelta).toBe(0);
    expect(fresh.early).toBe(true);
    expect(fresh.lowest).toBe("endurance");
    // With training from before last week, the change shows.
    const later = trainingStats([session(10, [lift("Back squat", 60, 5)]), session(2, [lift("Back squat", 60, 5)]), session(0, [lift("Back squat", 60, 5)])], TODAY, 70);
    expect(get(later, "consistency").delta).toBeGreaterThan(0);
    expect(later.levelDelta).toBeGreaterThan(0);
    expect(later.early).toBe(false);
  });

  it("leaves out unfinished workouts and future days", () => {
    const open = { ...session(1, [lift("Barbell bench press", 100, 5)]), endedAt: undefined };
    const future = session(-3, [lift("Barbell bench press", 100, 5)]);
    expect(trainingStats([open, future], TODAY, 70).level).toBe(0);
  });
});

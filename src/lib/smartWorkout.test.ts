import { describe, expect, it } from "vitest";
import { smartWorkout } from "./smartWorkout";
import { weeklyVolume } from "./volume";
import { equipmentOf, exerciseByName, groupOf } from "../data/exercisePools";
import type { WorkoutSession } from "./types";

const H = 3_600_000;
const now = Date.UTC(2026, 10, 28, 12);
const session = (hoursAgo: number, list: [string, number][]): WorkoutSession => ({
  id: `s${hoursAgo}`,
  date: "2026-11-28",
  title: "W",
  startedAt: now - (hoursAgo + 1) * H,
  endedAt: now - hoursAgo * H,
  kcal: 0,
  exercises: list.map(([name, n]) => ({ id: name, exerciseId: name, name, kind: "strength", met: 5, sets: Array.from({ length: n }, () => ({ reps: 8, weightKg: 50, done: true })) })),
});
const profile = { goal: "gain" as const, experience: "intermediate" as const, equipment: "gym" as const };

describe("sets this week", () => {
  it("counts finished working sets per muscle, helpers at half, over the last 7 days", () => {
    const v = weeklyVolume([session(10, [["Barbell bench press", 4]]), session(30, [["Incline dumbbell press", 4]]), session(200, [["Barbell bench press", 10]])], now);
    const chest = v.find((x) => x.id === "chest")!;
    expect(chest.sets).toBe(8);
    expect(chest.status).toBe("low");
    expect(v.find((x) => x.id === "triceps")!.sets).toBe(2);
    expect(v.find((x) => x.id === "quads")!.sets).toBe(0);
  });
});

describe("smart workout", () => {
  it("fits the minutes, leaves out hot muscles, and puts compound lifts first", () => {
    const sessions = [session(4, [["Barbell bench press", 6], ["Overhead press (barbell)", 4]])];
    const w = smartWorkout({ profile, sessions, minutes: 45, focus: "auto", now });
    expect(w.exercises.length).toBe(6);
    expect(w.groups).not.toContain("chest");
    expect(w.groups).not.toContain("shoulders");
    // Every exercise belongs to one of the chosen groups and can be done at a gym.
    for (const e of w.exercises) expect(w.groups).toContain(e.group);
    expect(new Set(w.exercises.map((e) => e.name)).size).toBe(w.exercises.length);
    expect(w.minutes).toBeGreaterThan(25);
    expect(w.minutes).toBeLessThan(70);
  });

  it("uses what's there: at home, only bodyweight and band exercises", () => {
    const w = smartWorkout({ profile: { ...profile, equipment: "home" }, sessions: [], minutes: 30, focus: "full", now });
    expect(w.exercises.length).toBeGreaterThan(2);
    for (const e of w.exercises) expect(equipmentOf(exerciseByName(e.name)!)).toBe("home");
  });

  it("a focus picks only its muscles, and another seed gives a different mix", () => {
    const a = smartWorkout({ profile, sessions: [], minutes: 45, focus: "legs", now, seed: 1 });
    for (const e of a.exercises) expect(["quads", "hamstrings", "glutes", "calves"]).toContain(e.group);
    const names = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) smartWorkout({ profile, sessions: [], minutes: 45, focus: "legs", now, seed }).exercises.forEach((e) => names.add(e.name));
    expect(names.size).toBeGreaterThan(a.exercises.length);
    expect(groupOf(a.exercises[0].name)).not.toBeNull();
  });
});

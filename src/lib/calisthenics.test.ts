import { describe, expect, it } from "vitest";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { CALI_PATHS, advanceCali, caliStep, caliSteps, levelsFromTest, startCali } from "./calisthenics";
import { advanceGoal, goalById, goalWorkout, startGoal, totalWorkouts } from "./goals";
import type { WorkoutSession } from "./types";

const def = goalById("cali28")!;

describe("Calisthenics · 28 days", () => {
  it("every step of every path is a real exercise", () => {
    for (const e of ["floor", "bar", "bars"] as const) for (const p of CALI_PATHS) for (const s of caliSteps(p, e)) expect(EXERCISE_BY_NAME.has(s.name), s.name).toBe(true);
  });

  it("16 workouts: push, pull, legs, skills, with tests at 8 and 16", () => {
    const c = startCali("bar", { push: 10, pull: 2, squat: 30, plank: 40 });
    expect(totalWorkouts(def, 28)).toBe(16);
    const titles = Array.from({ length: 16 }, (_, i) => goalWorkout(def, { days: 28, cali: c }, i).title);
    expect(titles.slice(0, 4)).toEqual(["Push day", "Pull day", "Leg day", "Skills and core"]);
    expect(titles[7]).toBe("Halfway test");
    expect(titles[15]).toBe("Final test");
    for (let i = 0; i < 16; i++) for (const e of goalWorkout(def, { days: 28, cali: c }, i).exercises) expect(EXERCISE_BY_NAME.has(e.name), e.name).toBe(true);
  });

  it("the test sets where each path starts", () => {
    expect(levelsFromTest({ push: 2, pull: 0, squat: 10, plank: 20 }, "bar")).toMatchObject({ push: 0, pull: 1, legs: 0, core: 0, hand: 0 });
    expect(levelsFromTest({ push: 30, pull: 6, squat: 50, plank: 100 }, "bars")).toMatchObject({ push: 3, pull: 3, dip: 2, legs: 2, core: 2, hand: 2 });
    // Without a bar, pulling is rows; nothing asks for a bar.
    const floor = startCali("floor", { push: 20, pull: 0, squat: 30, plank: 60 });
    for (let i = 0; i < 16; i++) for (const e of goalWorkout(def, { days: 28, cali: floor }, i).exercises) expect(e.name, `#${i}`).not.toMatch(/Pull-up|Hanging|Dead hang|Chest dip|Muscle-up/);
  });

  it("a new step starts at 70% of its target and builds to all of it", () => {
    const c = startCali("bar", { push: 10, pull: 0, squat: 20, plank: 30 });
    expect(caliStep(c, "push").name).toBe("Push-up");
    const reps = (i: number) => goalWorkout(def, { days: 28, cali: c }, i).exercises.find((e) => e.name === "Push-up")!.sets!.map((s) => s.reps);
    expect(reps(0)).toEqual([11, 11, 11, 11]);
    expect(reps(4)).toEqual([13, 13, 13, 13]);
    expect(reps(8)).toEqual([15, 15, 15, 15]);
  });

  it("hitting the target on every set unlocks the next step; falling short doesn't", () => {
    const c = startCali("bar", { push: 10, pull: 0, squat: 20, plank: 30 });
    const ex = (reps: number[]) => [{ name: "Push-up", sets: reps.map((r) => ({ reps: r, done: true })) }];
    expect(advanceCali(c, ex([15, 15, 14, 15]), 0, false).lv.push).toBe(1);
    const up = advanceCali(c, ex([15, 15, 15, 15]), 0, false);
    expect(up.lv.push).toBe(2);
    expect(caliStep(up, "push").name).toBe("Diamond push-up");
    expect(up.since.push).toBe(1);
  });

  it("a test day moves paths on and keeps the first numbers", () => {
    const st = startGoal(def, 28, "2026-01-01", undefined, startCali("bar", { push: 10, pull: 0, squat: 20, plank: 30 }));
    const s: WorkoutSession = { id: "t", date: "2026-01-12", title: "x", startedAt: 1, endedAt: 2, kcal: 50, goal: "cali28", exercises: [
      { id: "a", exerciseId: "a", name: "Push-up", kind: "strength", met: 4, sets: [{ reps: 26, weightKg: 0, done: true }] },
      { id: "b", exerciseId: "b", name: "Pull-up", kind: "strength", met: 4, sets: [{ reps: 4, weightKg: 0, done: true }] },
    ] };
    const next = advanceGoal({ ...st, done: 7 }, s, "2026-01-12");
    expect(next.cali!.test).toMatchObject({ push: 26, pull: 4 });
    expect(next.cali!.first).toMatchObject({ push: 10, pull: 0 });
    expect(next.cali!.lv.push).toBe(3);
    expect(caliStep(next.cali!, "pull").name).toBe("Pull-up");
  });
});

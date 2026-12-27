import { describe, expect, it } from "vitest";
import { BELLY_WEEKS, goalById, goalWorkout, startGoal, totalWorkouts } from "./goals";
import { PATTERNS, moveFor } from "./moveFigure";
import { exerciseIconKey } from "./exerciseIcon";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { markNextDone } from "./setDone";
import type { WorkoutSession } from "./types";

const def = goalById("belly6")!;
const ORDER = ["Plank", "Dead bug", "Glute bridge", "Mountain climber", "Side plank", "Cobra stretch"];

describe("Belly · 6 steps", () => {
  it("is three workouts a week for four weeks", () => {
    expect(def.perWeek).toBe(3);
    expect(totalWorkouts(def, 28)).toBe(12);
  });

  it("always keeps the six moves in the same order, all from the library", () => {
    const st = startGoal(def, 28, "2026-01-05");
    for (let i = 0; i < 12; i++) {
      const w = goalWorkout(def, st, i);
      expect(w.exercises.map((e) => e.name)).toEqual(ORDER);
    }
    for (const n of ORDER) expect(EXERCISE_BY_NAME.get(n), n).toBeTruthy();
  });

  it("starts with the times from the video and grows each week", () => {
    const st = startGoal(def, 28, "2026-01-05");
    const w1 = goalWorkout(def, st, 0);
    expect(w1.exercises.map((e) => e.targetReps)).toEqual(["30 s", "20", "20", "30 s", "20 s", "60 s"]);
    expect(w1.exercises.every((e) => e.sets!.length === 1)).toBe(true);
    const last = goalWorkout(def, st, 11);
    expect(last.title).toBe("Final: 3 full rounds");
    expect(last.exercises.slice(0, 5).every((e) => e.sets!.length === 3)).toBe(true);
    expect(last.exercises[0].targetReps).toBe("45 s");
    expect(BELLY_WEEKS.map((w) => w.rounds)).toEqual([1, 2, 2, 3]);
  });

  it("runs the first five as a circuit and the stretch once at the end", () => {
    const st = startGoal(def, 28, "2026-01-05");
    const w = goalWorkout(def, st, 3);
    const circuit = w.exercises.slice(0, 5);
    expect(circuit.every((e) => e.group === "A")).toBe(true);
    expect(circuit.slice(0, 4).every((e) => e.restSec === 0)).toBe(true);
    expect(circuit[4].restSec).toBe(60);
    const stretch = w.exercises[5];
    expect(stretch.group).toBeUndefined();
    expect(stretch.sets).toHaveLength(1);

    let s: WorkoutSession = { id: "s", date: "2026-01-05", title: w.title, startedAt: 1, kcal: 0, exercises: w.exercises };
    const order: string[] = [];
    for (let i = 0; i < 11; i++) {
      const r = markNextDone(s)!;
      order.push(r.done.name);
      s = r.session;
    }
    expect(order).toEqual([...ORDER.slice(0, 5), ...ORDER.slice(0, 5), "Cobra stretch"]);
  });
});

describe("core floor animations", () => {
  const move = (n: string) => {
    const e = EXERCISE_BY_NAME.get(n)!;
    return moveFor(exerciseIconKey(e), e.kind, e.name, e.equipment);
  };
  it("gives each of the six steps its own animation", () => {
    expect(ORDER.map(move)).toEqual(["plank", "deadBug", "bridge", "climber", "sidePlank", "cobra"]);
    expect(move("Dead bug with band")).toBe("deadBug");
    expect(move("Side plank with hip dip")).toBe("sidePlank");
  });

  it("keeps the side plank's elbow under the shoulder and the cobra's hips on the floor", () => {
    for (let i = 0; i <= 20; i++) {
      const k = i / 20;
      const sp = PATTERNS.sidePlank.frame(k);
      const support = sp.far[0];
      expect(support.b[1]).toBeCloseTo(93.5, 1);
      expect(Math.abs(support.a[0] - support.b[0])).toBeLessThan(0.01);
      const co = PATTERNS.cobra.frame(k);
      expect(co.trunk[0][1]).toBe(92);
      // The hand stays planted on the floor.
      expect(co.near[1].c[1]).toBeGreaterThan(92);
      // Dead bug: lying on the back the whole time.
      const db = PATTERNS.deadBug.frame(k);
      expect(db.trunk[0][1]).toBe(92);
      expect(db.trunk[0][3]).toBe(92);
    }
  });
});

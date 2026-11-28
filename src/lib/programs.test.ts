import { describe, expect, it } from "vitest";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { PROGRAMS, advance, nextWorkout, position, programById, startProgram, startingLifts } from "./programs";
import { blockSets, blockWeek, feedbackDelta } from "./block";
import { buildPlan } from "./fitness";
import type { WorkoutSession } from "./types";

const finish = (exercises: WorkoutSession["exercises"], hit = true): WorkoutSession => ({
  id: "s",
  date: "2026-11-28",
  title: "x",
  startedAt: 1,
  endedAt: 2,
  kcal: 0,
  exercises: exercises.map((e) => ({ ...e, sets: e.sets!.map((s, i) => ({ ...s, done: true, reps: hit || i > 0 ? s.reps : s.reps - 2 })) })),
});

describe("programs", () => {
  it("every exercise in every program is in the exercise list", () => {
    for (const p of PROGRAMS) for (const d of p.rotation) for (const l of d.lifts) expect(EXERCISE_BY_NAME.has(l.name), `${p.name}: ${l.name}`).toBe(true);
  });

  it("StrongLifts alternates A and B and adds 2.5 kg up top, 5 kg on squats after a clean workout", () => {
    const p = programById("sl5x5")!;
    let st = startProgram(p, { "Barbell back squat": 60, "Barbell bench press": 40, "Barbell row": 40, "Overhead press (barbell)": 30, Deadlift: 80 }, "2026-11-28");
    const a = nextWorkout(p, st);
    expect(a.title).toBe("Workout A");
    expect(a.exercises.map((e) => e.sets![0].weightKg)).toEqual([60, 40, 40]);
    st = advance(p, st, finish(a.exercises));
    expect(st.weights["Barbell back squat"]).toBe(65);
    expect(st.weights["Barbell bench press"]).toBe(42.5);
    const b = nextWorkout(p, st);
    expect(b.title).toBe("Workout B");
    expect(b.exercises[0].sets![0].weightKg).toBe(65);
  });

  it("a missed workout keeps the weight, and three misses in a row take it down 10%", () => {
    const p = programById("sl5x5")!;
    let st = startProgram(p, { "Barbell back squat": 100, "Barbell bench press": 60, "Barbell row": 60, "Overhead press (barbell)": 40, Deadlift: 120 }, "2026-11-28");
    for (let i = 0; i < 2; i++) {
      st = advance(p, st, finish(nextWorkout(p, st).exercises, false));
      expect(st.weights["Barbell back squat"]).toBe(100);
    }
    st = advance(p, st, finish(nextWorkout(p, st).exercises, false));
    expect(st.weights["Barbell back squat"]).toBe(90);
  });

  it("5/3/1 works from 90% of the best single, waves over 4 weeks and raises the training max each cycle", () => {
    const p = programById("531bbb")!;
    const lifts = startingLifts(p);
    expect(lifts.every((l) => l.kind === "pct")).toBe(true);
    let st = startProgram(p, { "Overhead press (barbell)": 60, Deadlift: 180, "Barbell bench press": 100, "Barbell back squat": 150 }, "2026-11-28");
    expect(st.tm["Barbell bench press"]).toBe(90);
    // Week 1, bench day: 65/75/85% of 90 → 57.5, 67.5, 77.5 for 5, 5, 5+.
    st = { ...st, done: 2 };
    const w1 = nextWorkout(p, st);
    expect(w1.exercises[0].sets!.map((s) => s.weightKg)).toEqual([57.5, 67.5, 77.5]);
    expect(w1.exercises[0].targetReps).toBe("5, 5, 5+");
    // Boring But Big: 5×10 at half.
    expect(w1.exercises[1].sets!.map((s) => s.weightKg)).toEqual([45, 45, 45, 45, 45]);
    // After 16 workouts (4 weeks × 4 days) the cycle repeats with heavier maxes.
    st = { ...st, done: 15 };
    st = advance(p, st, finish(nextWorkout(p, st).exercises));
    expect(position(p, st.done)).toEqual({ day: 0, week: 1, cycle: 2 });
    expect(st.tm["Barbell bench press"]).toBe(92.5);
    expect(st.tm["Barbell back squat"]).toBe(140);
  });

  it("GZCLP keeps a separate weight for each tier of the same lift", () => {
    const p = programById("gzclp")!;
    const keys = startingLifts(p).map((l) => l.key);
    expect(keys).toContain("T1 squat");
    expect(keys).toContain("T2 squat");
  });
});

describe("training blocks", () => {
  it("adds a set a week up to three, then halves the sets in the deload week", () => {
    expect([1, 2, 3, 4, 5].map((w) => blockSets(3, w, 6))).toEqual([3, 4, 5, 6, 6]);
    expect(blockSets(3, 6, 6)).toBe(2);
    expect(blockSets(4, 2, 5, -1)).toBe(4);
    expect(blockWeek({ start: "2026-11-02", weeks: 5, adjust: {} }, "2026-11-16")).toBe(3);
  });

  it("feedback: too sore or sore joints means fewer sets, an easy day means more", () => {
    expect(feedbackDelta("good", "very", "fine")).toBe(-1);
    expect(feedbackDelta("great", "none", "painful")).toBe(-1);
    expect(feedbackDelta("low", "none", "fine")).toBe(1);
    expect(feedbackDelta("good", "some", "fine")).toBe(0);
  });

  it("the plan takes the block's sets for the week", () => {
    const p = { goal: "gain" as const, experience: "intermediate" as const, trainingDays: 4 };
    const base = buildPlan(p, "upperlower").days[0].exercises[0].sets;
    const wk3 = buildPlan(p, "upperlower", { block: { week: 3, weeks: 5, adjust: {} } }).days[0].exercises[0].sets;
    const deload = buildPlan(p, "upperlower", { block: { week: 5, weeks: 5, adjust: {} } }).days[0].exercises[0].sets;
    expect(wk3).toBe(base + 2);
    expect(deload).toBe(Math.ceil(base / 2));
  });
});

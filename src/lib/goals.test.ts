import { describe, expect, it } from "vitest";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { GOALS, MAX_DAYS, advanceGoal, bodyFatPct, goalById, goalFit, goalProgress, goalWorkout, lengthChoices, startGoal, totalWorkouts, type GoalState } from "./goals";
import type { WorkoutSession } from "./types";

const man = { weightKg: 80, heightCm: 175, age: 30, sex: "male" as const };
const woman = { weightKg: 60, heightCm: 162, age: 27, sex: "female" as const };

const session = (goal: string, date: string, exercises: WorkoutSession["exercises"] = []): WorkoutSession => ({ id: date + goal, date, title: "x", startedAt: 1, endedAt: 2, exercises, kcal: 100, goal });

describe("goal challenges", () => {
  it("every workout of every plan uses exercises that exist", () => {
    for (const g of GOALS) {
      const st = { days: g.cut ? 90 : g.days, best: g.ask?.start };
      for (let i = 0; i < totalWorkouts(g, st.days); i++) {
        const w = goalWorkout(g, st, i);
        expect(w.exercises.length, `${g.id} #${i}`).toBeGreaterThan(0);
        for (const e of w.exercises) {
          expect(EXERCISE_BY_NAME.has(e.name), `${g.id}: ${e.name}`).toBe(true);
          if (e.kind === "strength") expect(e.sets!.every((s) => s.reps >= 1)).toBe(true);
          else expect(e.minutes).toBeGreaterThan(0);
        }
      }
    }
  });

  it("estimates body fat from BMI, age and sex", () => {
    expect(Math.round(bodyFatPct(man))).toBe(22);
    expect(Math.round(bodyFatPct(woman))).toBe(28);
  });

  it("works out a personal length for visible abs, never under 30 days", () => {
    const f = goalFit(goalById("abs")!, man);
    expect(f.loseKg).toBeGreaterThan(5);
    expect(f.days % 7).toBe(0);
    expect(f.days).toBeGreaterThanOrEqual(30);
    const lean = goalFit(goalById("abs")!, { weightKg: 62, heightCm: 180, age: 22, sex: "male" });
    expect(lean.loseKg).toBe(0);
    expect(lean.days).toBe(30);
  });

  it("caps a very long road at one challenge's length", () => {
    const f = goalFit(goalById("abs")!, { weightKg: 120, heightCm: 165, age: 45, sex: "female" });
    expect(f.capped).toBe(true);
    expect(f.days).toBe(MAX_DAYS);
  });

  it("marks lengths shorter than the safe pace as too fast", () => {
    const def = goalById("abs")!;
    const fit = goalFit(def, man);
    const c = lengthChoices(def, fit);
    // Your pace first, then only slower ones: nothing shorter, nothing too fast.
    expect(c[0].days).toBe(fit.days);
    expect(c.every((x) => x.realistic && x.days >= fit.days)).toBe(true);
    expect(c.length).toBeGreaterThan(1);
    expect(lengthChoices(goalById("plank5")!, goalFit(goalById("plank5")!, man))).toEqual([{ days: 30, realistic: true }]);
  });

  it("won't take someone below a healthy weight to lose 5 kg", () => {
    expect(goalFit(goalById("lose5")!, { weightKg: 50, heightCm: 165, age: 25, sex: "female" }).ok).toBe(false);
    const ok = goalFit(goalById("lose5")!, man);
    expect(ok.ok).toBe(true);
    expect(ok.days).toBeGreaterThanOrEqual(42);
  });

  it("gets harder week by week", () => {
    const abs = goalById("abs")!;
    const plank = (i: number) => goalWorkout(abs, { days: 60 }, i).exercises.find((e) => e.name === "Plank")!.sets![0].reps;
    expect(plank(abs.perWeek * 4)).toBeGreaterThan(plank(0));
    const p = goalById("plank5")!;
    const hold = (i: number) => Math.max(...goalWorkout(p, { days: 30, best: 30 }, i).exercises.flatMap((e) => e.sets!.map((s) => s.reps)));
    expect(hold(10)).toBeGreaterThan(hold(0));
    expect(hold(29)).toBe(300);
  });

  it("run-walk builds to a 5 km run", () => {
    const g = goalById("run5k")!;
    const first = goalWorkout(g, { days: 56 }, 0);
    expect(first.rows?.[1][1]).toMatchObject({ run: 1, walk: 1.5, times: 8 });
    expect(first.rows?.[1][3]).toMatchObject({ n: 20 });
    const last = goalWorkout(g, { days: 56 }, totalWorkouts(g, 56) - 1);
    expect(last.title).toBe("5 km run");
  });

  it("tests push-ups every two weeks and keeps the best", () => {
    const g = goalById("pushup50")!;
    expect(goalWorkout(g, { days: 42, best: 10 }, 5).test).toBe(true);
    expect(goalWorkout(g, { days: 42, best: 10 }, 4).test).toBeUndefined();
    const st = startGoal(g, 42, "2026-01-01", 10);
    const s = session("pushup50", "2026-01-03", [{ id: "a", exerciseId: "x", name: "Push-up", kind: "strength", met: 4, sets: [{ reps: 17, weightKg: 0, done: true }] }]);
    expect(advanceGoal(st, s, "2026-01-03")).toMatchObject({ done: 1, best: 17 });
  });

  it("moves the plan later after a missed workout instead of failing", () => {
    const g = goalById("glutes")!;
    const st: GoalState = startGoal(g, 45, "2026-01-01");
    // Day 1: a workout is due.
    expect(goalProgress(st, [], "2026-01-01")).toMatchObject({ day: 1, due: true, behind: 0, photoDay: true });
    // Day 8 with nothing done: three workouts behind, so the end moves a week later.
    const late = goalProgress(st, [], "2026-01-08");
    expect(late.behind).toBe(3);
    expect(late.days).toBe(45 + 7);
    // Done today: not due, not counted as behind.
    const today = goalProgress({ ...st, done: 1 }, [session("glutes", "2026-01-01")], "2026-01-01");
    expect(today).toMatchObject({ due: false, doneToday: true, behind: 0 });
    // Rest day between workouts.
    expect(goalProgress({ ...st, done: 1 }, [session("glutes", "2026-01-01")], "2026-01-02").due).toBe(false);
  });

  it("finishes after the last workout", () => {
    const g = goalById("plank5")!;
    const st = { ...startGoal(g, 30, "2026-01-01", 30), done: 29 };
    const s = session("plank5", "2026-01-30", [{ id: "a", exerciseId: "x", name: "Plank", kind: "strength", met: 4, sets: [{ reps: 300, weightKg: 0, done: true }] }]);
    const next = advanceGoal(st, s, "2026-01-30");
    expect(next).toMatchObject({ done: 30, best: 300, finished: "2026-01-30" });
    expect(goalProgress(next, [s], "2026-01-30").complete).toBe(true);
  });
});

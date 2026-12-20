import { describe, expect, it } from "vitest";
import { getRest, markNextDone, nextSet, nextSetText, onRest, setRestTimer } from "./setDone";
import type { WorkoutSession } from "./types";

const session = (): WorkoutSession =>
  ({
    id: "w1",
    date: "2026-12-20",
    title: "Push",
    startedAt: 0,
    exercises: [
      { id: "a", exerciseId: "x", name: "Barbell bench press", kind: "strength", met: 5, restSec: 120, sets: [{ reps: 8, weightKg: 60, done: true }, { reps: 8, weightKg: 62.5, done: false }] },
      { id: "b", exerciseId: "y", name: "Dumbbell lateral raise", kind: "strength", met: 4, group: "A", sets: [{ reps: 12, weightKg: 0, done: false }] },
      { id: "c", exerciseId: "z", name: "Cable triceps pushdown", kind: "strength", met: 4, group: "A", sets: [{ reps: 12, weightKg: 20, done: false }] },
    ],
  }) as unknown as WorkoutSession;

describe("Set done from a notification", () => {
  it("finds the next set and says what it is", () => {
    const n = nextSet(session())!;
    expect(n).toMatchObject({ exId: "a", index: 1, kg: 62.5, reps: 8, n: 2, of: 2 });
    expect(nextSetText(n)).toBe("Barbell bench press · 62.5 kg × 8 · set 2 of 2");
    expect(nextSetText({ ...n, kg: 0 })).toBe("Barbell bench press · 8 reps · set 2 of 2");
    expect(nextSetText(null)).toMatch(/^Every set done/);
  });

  it("ticks it, rests as the plan says, and not inside a superset", () => {
    const one = markNextDone(session())!;
    expect(one.restSec).toBe(120);
    expect(one.session.exercises[0].sets![1].done).toBe(true);
    const two = markNextDone(one.session)!;
    expect(two.done.exId).toBe("b");
    expect(two.restSec).toBeNull();
    const three = markNextDone(two.session)!;
    expect(three.restSec).toBe(90);
    expect(nextSet(three.session)).toBeNull();
    expect(markNextDone(three.session)).toBeNull();
  });

  it("shares the rest countdown with the workout screen", () => {
    const seen: unknown[] = [];
    const off = onRest((r) => seen.push(r));
    setRestTimer({ endsAt: 5, total: 90 });
    off();
    setRestTimer(null);
    expect(seen).toEqual([{ endsAt: 5, total: 90 }]);
    expect(getRest()).toBeNull();
  });
});

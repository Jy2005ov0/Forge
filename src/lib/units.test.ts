import { afterEach, describe, expect, it } from "vitest";
import { fmtW, fromUnit, roundLoad, setLiftUnitNow, wNum } from "./units";
import { suggestNext, sessionRecords } from "./records";
import { warmupSets } from "./lifting";
import type { WorkoutSession } from "./types";

afterEach(() => setLiftUnitNow("kg"));

describe("lifting units", () => {
  it("shows kg as stored and pounds converted", () => {
    expect(fmtW(60)).toBe("60 kg");
    setLiftUnitNow("lb");
    expect(fmtW(fromUnit(135))).toBe("135 lb");
    expect(wNum(100)).toBe(220.5);
  });

  it("rounds suggestions to plates in the person's unit", () => {
    expect(roundLoad(61)).toBe(60);
    setLiftUnitNow("lb");
    // 61 kg is 134.5 lb: the nearest 5 lb is 135.
    expect(wNum(roundLoad(61))).toBe(135);
    expect(wNum(roundLoad(100, 5))).toBe(220);
  });

  it("suggests the next weight in pounds", () => {
    setLiftUnitNow("lb");
    const top = fromUnit(135);
    const next = suggestNext({ sets: [1, 2, 3].map(() => ({ reps: 12, weightKg: top, done: true })) }, "8–12", "bench-press");
    expect(next?.text).toContain("140 lb");
    expect(wNum(next!.weightKg)).toBe(140);
  });

  it("warms up from a 45 lb bar in pounds", () => {
    setLiftUnitNow("lb");
    const w = warmupSets(fromUnit(225));
    expect(wNum(w[0].kg)).toBe(45);
    for (const x of w) expect(wNum(x.kg) % 5).toBe(0);
  });
});

describe("records in a workout", () => {
  const s = (id: string, kg: number, reps: number, endedAt?: number): WorkoutSession =>
    ({ id, date: "2026-10-0" + id, title: "Push", startedAt: 1, endedAt, exercises: [{ id: "e" + id, exerciseId: "bench-press", name: "Bench press", kind: "strength", met: 5, sets: [{ reps, weightKg: kg, done: true }] }] }) as unknown as WorkoutSession;
  it("counts a lift that beats the last best, not a first attempt", () => {
    expect(sessionRecords([s("1", 60, 5, 2)], s("2", 62.5, 5))).toHaveLength(1);
    expect(sessionRecords([s("1", 60, 5, 2)], s("2", 57.5, 5))).toHaveLength(0);
    expect(sessionRecords([], s("2", 62.5, 5))).toHaveLength(0);
  });
});

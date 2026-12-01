import { describe, expect, it } from "vitest";
import { decodeCard, encodeCard, myCard } from "./buddies";
import { recordTimeline } from "./records";
import { recipeFood, recipeTotals } from "./recipe";
import { DEFAULT_PROFILE } from "./store";
import { ZERO } from "./nutrition";
import type { WorkoutSession } from "./types";

const w = (date: string, minutes = 45, kg = 0): WorkoutSession => ({
  id: date,
  date,
  title: "Push",
  startedAt: new Date(`${date}T10:00`).getTime(),
  endedAt: new Date(`${date}T10:00`).getTime() + minutes * 60000,
  kcal: 300,
  exercises: kg ? [{ id: "b", exerciseId: "bench", name: "Bench press", kind: "strength", met: 5, sets: [{ reps: 5, weightKg: kg, done: true }] }] : [],
});

describe("workout buddies", () => {
  it("makes a buddy code from this week's training and reads it back", () => {
    const s = { profile: { ...DEFAULT_PROFILE, name: "Jien Loke" }, sessions: [w("2026-11-24"), w("2026-12-01"), w("2026-12-03", 30)], log: [] };
    const card = myCard(s, "abc", "2026-12-03", 1000);
    expect(card).toMatchObject({ name: "Jien", weekWorkouts: 2, weekMinutes: 75, weekStreak: 2, last: { title: "Push", date: "2026-12-03" } });
    const code = encodeCard(card);
    expect(code.startsWith("FORGE-BUDDY:")).toBe(true);
    // Found inside a whole message, even with other text around it.
    expect(decodeCard(`Add me! ${code} see you at the gym`)).toEqual(card);
  });
  it("rejects anything that isn't a buddy code", () => {
    expect(decodeCard("hello")).toBeNull();
    expect(decodeCard("FORGE-BUDDY:notbase64!!")).toBeNull();
    expect(decodeCard(`FORGE-BUDDY:${btoa(JSON.stringify({ v: 2 }))}`)).toBeNull();
  });
  it("handles names in any script", () => {
    const card = myCard({ profile: { ...DEFAULT_PROFILE, name: "李明" }, sessions: [], log: [] }, "x", "2026-12-03");
    expect(decodeCard(encodeCard(card))!.name).toBe("李明");
  });
});

describe("records timeline", () => {
  it("lists each time a lift's best went up, newest first, leaving out the first try", () => {
    const tl = recordTimeline([w("2026-11-01", 45, 60), w("2026-11-08", 45, 65), w("2026-11-15", 45, 62.5), w("2026-11-22", 45, 70)]);
    expect(tl.map((e) => [e.date, e.weightKg])).toEqual([
      ["2026-11-22", 70],
      ["2026-11-08", 65],
    ]);
    expect(tl[1].previous).toBeCloseTo(70);
  });
});

describe("recipe builder", () => {
  const items = [
    { foodId: "c", name: "Chicken", grams: 600, per100: { ...ZERO, kcal: 200, protein: 25 } },
    { foodId: "r", name: "Coconut milk", grams: 400, per100: { ...ZERO, kcal: 200, fat: 20 } },
  ];
  it("splits the pot into portions", () => {
    const r = recipeTotals({ name: "Curry", items, portions: 4 });
    expect(r.total.kcal).toBe(2000);
    expect(r.perPortion.kcal).toBe(500);
    expect(r.perPortion.protein).toBe(37.5);
    expect(r.portionG).toBe(250);
  });
  it("uses the cooked weight for nutrition per 100 g", () => {
    const f = recipeFood({ name: "Curry", items, portions: 4, cookedG: 800 }, "id");
    expect(f.per100.kcal).toBe(250);
    expect(f.servings[0]).toEqual({ label: "1 portion", grams: 200 });
    expect(f.category).toBe("My Recipes");
  });
});

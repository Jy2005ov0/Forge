import { describe, expect, it } from "vitest";
import { PRESETS, at, phases, totalSeconds } from "./intervals";
import { splits, type Pt } from "./runTracking";
import { profileStats } from "./profileStats";
import type { WorkoutSession } from "./types";

describe("interval timer", () => {
  it("Tabata: 10 s count-in, 8 × (20 on, 10 off) with no rest after the last round", () => {
    const s = PRESETS[0].s;
    const list = phases(s);
    expect(list[0]).toEqual({ kind: "prepare", round: 0, seconds: 10 });
    expect(list.filter((p) => p.kind === "work")).toHaveLength(8);
    expect(list.filter((p) => p.kind === "rest")).toHaveLength(7);
    expect(totalSeconds(s)).toBe(10 + 8 * 20 + 7 * 10);
    expect(at(list, 0)).toMatchObject({ index: 0, left: 10, done: false });
    expect(at(list, 10.2).phase).toMatchObject({ kind: "work", round: 1 });
    expect(at(list, 10.2).left).toBe(20);
    expect(at(list, 31).phase.kind).toBe("rest");
    expect(at(list, totalSeconds(s) + 1).done).toBe(true);
  });
});

describe("run splits", () => {
  it("times each full kilometre from the moving points, leaving pauses out", () => {
    // About 11 m a point, 3 s apart (5:27 /km), in two stretches with a long pause between.
    const pts = (n: number, from: number, t0: number): Pt[] => Array.from({ length: n }, (_, i) => [3 + (from + i) * 0.0001, 101.7, t0 + i * 3000]);
    const a = pts(100, 0, 0);
    const b = pts(120, 100, 10_000_000);
    const out = splits([a, b]);
    expect(out).toHaveLength(2);
    for (const s of out) expect(s).toBeGreaterThan(260);
    for (const s of out) expect(s).toBeLessThan(290);
  });
});

describe("lifting profile", () => {
  const s = (date: string, kg: number): WorkoutSession => ({
    id: date,
    date,
    title: "W",
    startedAt: Date.parse(`${date}T10:00:00Z`),
    endedAt: Date.parse(`${date}T11:00:00Z`),
    kcal: 0,
    exercises: [{ id: "x", exerciseId: "bench", name: "Barbell bench press", kind: "strength", met: 5, sets: [{ reps: 5, weightKg: kg, done: true }] }],
  });
  it("counts workouts, hours, kg lifted, week streaks and best lifts", () => {
    const st = profileStats([s("2026-11-02", 80), s("2026-11-10", 85), s("2026-11-17", 90), s("2026-11-27", 95), s("2026-10-01", 60)], "2026-11-28");
    expect(st.workouts).toBe(5);
    expect(st.hours).toBe(5);
    expect(st.tonnage).toBe(5 * (80 + 85 + 90 + 95 + 60));
    expect(st.streak).toBe(4);
    expect(st.bestStreak).toBe(4);
    expect(st.lifts[0].weightKg).toBe(95);
  });
});

describe("home-screen widget", () => {
  it("works out calories left the same way as Today: target − eaten + burned", async () => {
    const { widgetNumbers } = await import("./widget");
    const { getState } = await import("./store");
    const s = getState();
    const today = "2026-11-28";
    const n0 = widgetNumbers({ ...s, log: [], sessions: [], days: [] }, today);
    const n = widgetNumbers(
      {
        ...s,
        days: [],
        log: [{ id: "l", date: today, meal: "lunch", name: "Rice", grams: 200, nutrients: { kcal: 500, protein: 20, carbs: 100, fat: 2 }, source: "db", createdAt: 1 }],
        sessions: [{ id: "w", date: today, title: "W", startedAt: 1, endedAt: 2, kcal: 300, exercises: [] }],
      } as unknown as typeof s,
      today,
    );
    expect(n.eaten).toBe(500);
    expect(n.burned).toBe(300);
    expect(n.left).toBe(n0.target - 500 + 300);
    expect(n.protein).toBe(20);
  });
  it("shows today's plan, or a rest day, for the plan widget", async () => {
    const { planWidgetData } = await import("./widget");
    const { getState } = await import("./store");
    const { planFor } = await import("./fitness");
    const s = { ...getState(), sessions: [] };
    const plan = planFor(s);
    const day = plan.days[0];
    // A date that falls on the plan's first training day.
    const base = new Date(2026, 10, 30); // a Monday
    const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + day.weekday);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const w = planWidgetData(s, key);
    expect(w.rest).toBe(false);
    expect(w.title).toBe(day.title);
    expect(w.sub).toContain(`${day.exercises.length} exercises`);
    expect(w.items.split("\n")[0]).toBe(`• ${day.exercises[0].name}`);
    const restDay = [0, 1, 2, 3, 4, 5, 6].find((wd) => !plan.days.some((d) => d.weekday === wd));
    if (restDay !== undefined) {
      const r = new Date(base.getFullYear(), base.getMonth(), base.getDate() + restDay);
      const rk = `${r.getFullYear()}-${String(r.getMonth() + 1).padStart(2, "0")}-${String(r.getDate()).padStart(2, "0")}`;
      expect(planWidgetData(s, rk).rest).toBe(true);
    }
  });
});

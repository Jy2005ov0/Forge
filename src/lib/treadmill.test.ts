import { beforeEach, describe, expect, it } from "vitest";
import { at, effort, kcalPerMin, metresAt, PRESETS, splitsOf, totalClimb, totalKcal, totalMetres, totalSec, upTo } from "./treadmill";
import { current, elapsed, endWalk, getLive, pauseWalk, resumeWalk, setIncline, setSpeed, startWalk, tooHard, walked } from "./treadmillLive";

const KG = 61;
const P = (id: string) => PRESETS.find((p) => p.id === id)!.segments;

describe("treadmill calories (ACSM)", () => {
  it("counts the hill: 30 min at 5 km/h is ~108 kcal flat and ~273 kcal at 12%", () => {
    expect(kcalPerMin(5, 0, KG) * 30).toBeCloseTo(108, 0);
    expect(kcalPerMin(5, 12, KG) * 30).toBeCloseTo(273, 0);
    expect(kcalPerMin(6, 8, KG) * 30).toBeCloseTo(255, 0);
  });
  it("uses the running equation from 8 km/h and blends between a fast walk and a jog", () => {
    const walk = kcalPerMin(6.4, 1, KG);
    const mid = kcalPerMin(7.2, 1, KG);
    const run = kcalPerMin(8, 1, KG);
    expect(walk).toBeLessThan(mid);
    expect(mid).toBeLessThan(run);
    expect(kcalPerMin(9, 1, KG)).toBeCloseTo(((0.2 * 150 + 0.9 * 150 * 0.01 + 3.5) * KG * 5) / 1000, 5);
    expect(kcalPerMin(0, 10, KG)).toBe(0);
  });
  it("scales with weight", () => {
    expect(kcalPerMin(5, 5, 90) / kcalPerMin(5, 5, 60)).toBeCloseTo(1.5, 5);
  });
  it("labels effort the same whatever you weigh", () => {
    expect(effort(5, 1)).toBe("easy");
    expect(effort(5.5, 4)).toBe("steady");
    expect(effort(5.5, 8)).toBe("hard");
    expect(effort(9, 1)).toBe("hard");
  });
});

describe("guided walks", () => {
  it("are all 30 minutes", () => {
    for (const p of PRESETS) expect(totalSec(p.segments)).toBe(1800);
  });
  it("12-3-30 is 12% at 4.8 km/h: 2.4 km, 288 m up, ~263 kcal", () => {
    expect(totalMetres(P("12-3-30"))).toBeCloseTo(2400, 0);
    expect(totalClimb(P("12-3-30"))).toBeCloseTo(288, 0);
    expect(totalKcal(P("12-3-30"), KG)).toBeCloseTo(263, 0);
  });
  it("Hill pyramid goes up to 10% and back: ~2.64 km, ~131 m up, ~184 kcal", () => {
    expect(P("pyramid").map((s) => s.incline)).toEqual([1, 4, 6, 8, 10, 8, 6, 4, 0]);
    expect(totalMetres(P("pyramid")) / 1000).toBeCloseTo(2.64, 2);
    expect(Math.round(totalClimb(P("pyramid")))).toBe(131);
    expect(Math.round(totalKcal(P("pyramid"), KG))).toBe(184);
  });
  it("intervals alternate a 9 km/h run with a 5.5 km/h walk six times", () => {
    const s = P("intervals");
    expect(s.filter((x) => x.kmh === 9)).toHaveLength(6);
    expect(s.filter((x) => x.kmh === 5.5)).toHaveLength(6);
  });
  it("finds the step at a time and cuts a plan short", () => {
    expect(at(P("pyramid"), 13 * 60 + 40)).toMatchObject({ index: 3, left: 20 });
    expect(at(P("pyramid"), 1800).done).toBe(true);
    expect(totalSec(upTo(P("pyramid"), 400))).toBe(400);
    expect(metresAt(P("12-3-30"), 900)).toBeCloseTo(1200, 0);
  });
  it("splits each kilometre from speed: 12 km/h is 5:00 a km", () => {
    expect(splitsOf([{ sec: 1500, kmh: 12, incline: 0 }])).toEqual([300, 300, 300, 300, 300]);
    expect(splitsOf([{ sec: 150, kmh: 12, incline: 0 }, { sec: 360, kmh: 6, incline: 0 }])).toEqual([150 + 300]);
  });
});

describe("a walk in progress", () => {
  const T0 = 1_000_000;
  const s = (sec: number) => T0 + sec * 1000;
  beforeEach(() => endWalk());

  it("follows the plan, keeps a change for the rest of its step, and records what was walked", () => {
    startWalk({ preset: "pyramid" }, T0);
    expect(current(getLive()!, s(10))).toMatchObject({ step: 0, kmh: 5, incline: 1 });
    // Two minutes in, a little faster for the rest of the warm-up.
    setSpeed(5.4, s(120));
    expect(current(getLive()!, s(200))).toMatchObject({ step: 0, kmh: 5.4 });
    // The next step starts at its own speed again.
    expect(current(getLive()!, s(310))).toMatchObject({ step: 1, kmh: 5.5, incline: 4 });
    expect(walked(getLive()!, s(360))).toEqual([
      { sec: 120, kmh: 5, incline: 1 },
      { sec: 180, kmh: 5.4, incline: 1 },
      { sec: 60, kmh: 5.5, incline: 4 },
    ]);
  });

  it("stops the clock while paused", () => {
    startWalk({ kmh: 6, incline: 3 }, T0);
    pauseWalk(s(60));
    expect(elapsed(getLive()!, s(500))).toBe(60);
    resumeWalk(s(500));
    expect(elapsed(getLive()!, s(530))).toBe(90);
    expect(walked(getLive()!, s(530))).toEqual([{ sec: 90, kmh: 6, incline: 3 }]);
  });

  it("a free walk changes as you tap, and keeps going", () => {
    startWalk({ kmh: 5, incline: 0 }, T0);
    setIncline(6, s(300));
    setIncline(99, s(600));
    expect(current(getLive()!, s(700))).toMatchObject({ incline: 15, done: false });
    expect(walked(getLive()!, s(900)).map((x) => [x.sec, x.incline])).toEqual([[300, 0], [300, 6], [300, 15]]);
  });

  it("Too hard eases this step and every step after it", () => {
    startWalk({ preset: "pyramid" }, T0);
    tooHard(s(13 * 60));
    const w = getLive()!;
    expect(current(w, s(13 * 60 + 5))).toMatchObject({ kmh: 5, incline: 6 });
    expect(w.plan.slice(4).map((x) => x.incline)).toEqual([8, 6, 4, 2, 0]);
    expect(w.plan.slice(0, 4).map((x) => x.incline)).toEqual([1, 4, 6, 8]);
  });

  it("knows when a guided walk is over", () => {
    startWalk({ preset: "12-3-30" }, T0);
    expect(current(getLive()!, s(1799)).done).toBe(false);
    expect(current(getLive()!, s(1800)).done).toBe(true);
  });
});

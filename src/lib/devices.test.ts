import { describe, expect, it } from "vitest";
import { cardioPoints, maxHrOf, parseHeartRate, restingAvg, summarize, zoneOf } from "./hrZones";
import { sleepByDay, workoutFromHealth } from "./health";
import type { HealthSample, Workout } from "@capgo/capacitor-health";
import type { WorkoutSession } from "./types";

describe("heart-rate zones", () => {
  it("works out max heart rate from age unless set", () => {
    expect(maxHrOf({ age: 30 })).toBe(187);
    expect(maxHrOf({ age: 30, maxHr: 195 })).toBe(195);
  });
  it("puts a heart rate in the right zone", () => {
    expect(zoneOf(80, 200)).toBe(0);
    expect(zoneOf(100, 200)).toBe(1);
    expect(zoneOf(130, 200)).toBe(2);
    expect(zoneOf(150, 200)).toBe(3);
    expect(zoneOf(170, 200)).toBe(4);
    expect(zoneOf(185, 200)).toBe(5);
  });
  it("summarises readings: average, peak and seconds per zone, capping gaps at 15 s", () => {
    const t0 = 1_000_000;
    // 60 s at 130 (zone 2), then 60 s at 170 (zone 4), one reading a second.
    const r: [number, number][] = [];
    for (let i = 0; i < 60; i++) r.push([t0 + i * 1000, 130]);
    for (let i = 60; i < 120; i++) r.push([t0 + i * 1000, 170]);
    const s = summarize(r, 200)!;
    expect(s.avg).toBe(150);
    expect(s.max).toBe(170);
    expect(s.zones[1]).toBe(60);
    expect(s.zones[3]).toBe(60);
    expect(s.points!.length).toBe(12);
    // A 10-minute gap counts as 15 s, not 10 minutes.
    const gap = summarize([[t0, 150], [t0 + 600_000, 150]], 200)!;
    expect(gap.zones[2]).toBe(16);
    expect(summarize([[t0, 150]], 200)).toBeNull();
  });
  it("counts cardio points: zone 2–3 minutes once, zone 4–5 twice", () => {
    const s = { date: "2026-12-01", hr: { avg: 150, max: 170, zones: [0, 600, 600, 300, 0] } } as unknown as WorkoutSession;
    expect(cardioPoints([s], "2026-11-25", "2026-12-01")).toBe(30);
    expect(cardioPoints([s], "2026-11-01", "2026-11-07")).toBe(0);
  });
  it("averages resting heart rate over days that have one", () => {
    expect(restingAvg([{ id: "2026-12-01", waterMl: 0, restingHr: 60 }, { id: "2026-12-02", waterMl: 0, restingHr: 64 }, { id: "2026-12-03", waterMl: 0 }], "2026-12-01", "2026-12-03")).toBe(62);
    expect(restingAvg([], "2026-12-01", "2026-12-03")).toBeNull();
  });
  it("reads Bluetooth heart-rate packets in 8- and 16-bit form", () => {
    expect(parseHeartRate(new DataView(new Uint8Array([0x00, 72]).buffer))).toBe(72);
    expect(parseHeartRate(new DataView(new Uint8Array([0x01, 0x2c, 0x01]).buffer))).toBe(300);
    expect(parseHeartRate(new DataView(new Uint8Array([0x00]).buffer))).toBeNull();
  });
});

describe("Apple Health / Health Connect", () => {
  it("adds up sleep by wake-up day, leaving out awake and in-bed time", () => {
    const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).toISOString();
    const samples = [
      { dataType: "sleep", value: 0, unit: "minute", startDate: at(29, 23), endDate: at(30, 7), stages: [
        { startDate: at(29, 23), endDate: at(30, 3), stage: "light", durationMinutes: 240 },
        { startDate: at(30, 3), endDate: at(30, 3, 30), stage: "awake", durationMinutes: 30 },
        { startDate: at(30, 3, 30), endDate: at(30, 7), stage: "deep", durationMinutes: 210 },
      ] },
      { dataType: "sleep", value: 0, unit: "minute", startDate: at(30, 14), endDate: at(30, 14, 30), sleepState: "asleep" },
    ] as HealthSample[];
    expect(sleepByDay(samples).get("2026-11-30")).toBe(8);
  });
  it("turns a watch workout into a Forge workout", () => {
    const w: Workout = { workoutType: "running", duration: 1800, totalEnergyBurned: 320, totalDistance: 5100, startDate: new Date(2026, 10, 30, 7).toISOString(), endDate: new Date(2026, 10, 30, 7, 30).toISOString(), sourceName: "Mi Fitness", platformId: "abc" };
    const s = workoutFromHealth(w, 70);
    expect(s.title).toBe("Run");
    expect(s.date).toBe("2026-11-30");
    expect(s.kcal).toBe(320);
    expect(s.distanceM).toBe(5100);
    expect(s.exercises[0].minutes).toBe(30);
    expect(s.healthId).toBe("abc");
    expect(s.source).toBe("Mi Fitness");
    // No calories from the watch: worked out from the activity and weight.
    const yoga = workoutFromHealth({ ...w, workoutType: "yoga", totalEnergyBurned: undefined, totalDistance: undefined }, 70);
    expect(yoga.kcal).toBe(92);
    expect(yoga.distanceM).toBeUndefined();
  });
});

describe("band picker order", async () => {
  const { rankBands } = await import("./heartRate");
  it("puts bands sending heart rate first, then ones connected to the phone, then the strongest signal", () => {
    const list = rankBands([
      { id: "a", name: "Speaker", hr: false, connected: false, rssi: -30 },
      { id: "b", name: "Band 9", hr: false, connected: true },
      { id: "c", name: "Strap far", hr: true, connected: false, rssi: -90 },
      { id: "d", name: "Band 10", hr: true, connected: true },
      { id: "e", name: "Strap near", hr: true, connected: false, rssi: -50 },
    ]);
    expect(list.map((b) => b.name)).toEqual(["Band 10", "Strap near", "Strap far", "Band 9", "Speaker"]);
  });
});

describe("bands without heart rate broadcast", async () => {
  const { cantBroadcast } = await import("./heartRate");
  it("knows Xiaomi bands up to 9 Pro can't, and the 10 can", () => {
    for (const n of ["Xiaomi Smart Band 9 Pro A1B2", "Xiaomi Smart Band 9", "Mi Smart Band 8", "Redmi Smart Band 2", "Mi Band 7"]) expect(cantBroadcast(n)).toBe(true);
    for (const n of ["Xiaomi Smart Band 10", "Xiaomi Smart Band 10 Pro", "Polar H10", "Amazfit Balance", "HUAWEI WATCH GT 4"]) expect(cantBroadcast(n)).toBe(false);
  });
});

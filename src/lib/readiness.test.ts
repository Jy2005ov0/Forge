import { describe, expect, it } from "vitest";
import { readiness } from "./readiness";
import type { DayStats, WorkoutSession } from "./types";

const day = (id: string, x: Partial<DayStats> = {}): DayStats => ({ id, waterMl: 0, ...x });
const trained = (date: string) => ({ id: date, date, endedAt: 1, startedAt: 0, title: "", kcal: 0, exercises: [] }) as WorkoutSession;

describe("ready to train?", () => {
  it("says nothing without a check-in or heart data", () => {
    expect(readiness([], [], "2026-12-10")).toBeNull();
  });
  it("is good to go after a good night and good energy", () => {
    expect(readiness([day("2026-12-10", { sleepH: 8, energy: 4, mood: 4 })], [], "2026-12-10")!.level).toBe("go");
  });
  it("suggests an easier day after short sleep", () => {
    const r = readiness([day("2026-12-10", { sleepH: 5.5, energy: 3 })], [], "2026-12-10")!;
    expect(r.level).toBe("easy");
    expect(r.reasons).toEqual(["short sleep"]);
  });
  it("suggests rest with a high resting heart rate, low energy and days without a break", () => {
    const usual = ["03", "04", "05", "06", "07"].map((d) => day(`2026-12-${d}`, { restingHr: 58 }));
    const r = readiness([...usual, day("2026-12-10", { restingHr: 66, energy: 2 })], ["2026-12-07", "2026-12-08", "2026-12-09"].map(trained), "2026-12-10")!;
    expect(r.level).toBe("rest");
    expect(r.reasons).toEqual(["low energy", "resting heart rate up", "no rest day in a while"]);
  });
});

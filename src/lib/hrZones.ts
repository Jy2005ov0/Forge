import type { DayStats, HeartSummary, Profile, WorkoutSession } from "./types";

// Heart-rate zones as a share of the person's highest heart rate:
// 1 warm-up 50–60 %, 2 easy 60–70 %, 3 aerobic 70–80 %, 4 threshold 80–90 %, 5 max 90 %+.
export const ZONE_FLOOR = [0.5, 0.6, 0.7, 0.8, 0.9] as const;
export const ZONE_NAMES = ["Warm-up", "Easy", "Aerobic", "Threshold", "Max"] as const;
export const ZONE_COLORS = ["var(--label-3)", "var(--blue)", "var(--green)", "var(--orange)", "var(--red)"] as const;

/** Highest heart rate: the person's own, or worked out from age (Tanaka: 208 − 0.7 × age). */
export const maxHrOf = (p: Pick<Profile, "age" | "maxHr">) => p.maxHr ?? Math.round(208 - 0.7 * p.age);

/** Zone 1–5 for a heart rate, or 0 below zone 1 (resting). */
export function zoneOf(bpm: number, maxHr: number): number {
  const f = bpm / maxHr;
  for (let z = 5; z >= 1; z--) if (f >= ZONE_FLOOR[z - 1]) return z;
  return 0;
}

/**
 * Average, peak and time in each zone from readings [ms timestamp, bpm], oldest first.
 * Each reading counts until the next one, but never more than 15 s (a dropped connection
 * shouldn't fill the gap). Null with fewer than 2 readings.
 */
export function summarize(readings: [number, number][], maxHr: number): HeartSummary | null {
  const r = readings.filter(([, b]) => b >= 30 && b <= 240);
  if (r.length < 2) return null;
  const zones: HeartSummary["zones"] = [0, 0, 0, 0, 0];
  let weighted = 0;
  let total = 0;
  let max = 0;
  const points: [number, number][] = [];
  const t0 = r[0][0];
  let lastPoint = -Infinity;
  for (let i = 0; i < r.length; i++) {
    const [at, bpm] = r[i];
    const dt = i + 1 < r.length ? Math.min(15, Math.max(0, (r[i + 1][0] - at) / 1000)) : 1;
    weighted += bpm * dt;
    total += dt;
    max = Math.max(max, bpm);
    const z = zoneOf(bpm, maxHr);
    if (z) zones[z - 1] += dt;
    if ((at - t0) / 1000 - lastPoint >= 10) {
      lastPoint = (at - t0) / 1000;
      points.push([Math.round(lastPoint), Math.round(bpm)]);
    }
  }
  return { avg: Math.round(weighted / total), max: Math.round(max), zones: zones.map(Math.round) as HeartSummary["zones"], points: points.slice(0, 1500) };
}

/**
 * Cardio points for a week: a minute in zone 2–3 is 1 point, in zone 4–5 is 2 points
 * (like the WHO's 150 minutes of moderate or 75 of vigorous activity). The weekly goal is 150.
 */
export const CARDIO_GOAL = 150;
export function cardioPoints(sessions: WorkoutSession[], from: string, to: string): number {
  let pts = 0;
  for (const s of sessions) {
    if (!s.hr || s.date < from || s.date > to) continue;
    const z = s.hr.zones;
    pts += (z[1] + z[2]) / 60 + ((z[3] + z[4]) / 60) * 2;
  }
  return Math.round(pts);
}

/** Average resting heart rate over the days given (those that have one). */
export function restingAvg(days: DayStats[], from: string, to: string): number | null {
  const v = days.filter((d) => d.id >= from && d.id <= to && d.restingHr).map((d) => d.restingHr!);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

/**
 * Heart rate from a Bluetooth Heart Rate Measurement (0x2A37) value: the first byte's lowest bit
 * says whether the rate is one byte or two (little-endian).
 */
export function parseHeartRate(v: DataView): number | null {
  if (v.byteLength < 2) return null;
  const flags = v.getUint8(0);
  const bpm = flags & 1 ? (v.byteLength >= 3 ? v.getUint16(1, true) : null) : v.getUint8(1);
  return bpm && bpm > 0 ? bpm : null;
}

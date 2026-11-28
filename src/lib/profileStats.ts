import { sessionMinutes, sessionVolume } from "./fitness";
import { personalRecords } from "./records";
import type { WorkoutSession } from "./types";

// The lifting profile: totals for all time, week streaks and the best lifts.

const DAY = 86_400_000;
const weekIndex = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  // Weeks start on Monday.
  return Math.floor((Date.UTC(y, m - 1, d) / DAY + 3) / 7);
};

export function profileStats(sessions: WorkoutSession[], today: string) {
  const done = sessions.filter((s) => s.endedAt);
  const minutes = done.reduce((a, s) => a + sessionMinutes(s), 0);
  const tonnage = done.reduce((a, s) => a + sessionVolume(s), 0);
  const weeks = new Set(done.map((s) => weekIndex(s.date)));
  // Current streak: weeks in a row with a workout, counting back from this week (or last week,
  // when this week has none yet).
  const now = weekIndex(today);
  let streak = 0;
  for (let w = weeks.has(now) ? now : now - 1; weeks.has(w); w--) streak++;
  let best = 0;
  let run = 0;
  const sorted = [...weeks].sort((a, b) => a - b);
  sorted.forEach((w, i) => {
    run = i && w === sorted[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  const lifts = personalRecords(done)
    .filter((b) => b.weightKg > 0)
    .sort((a, b) => b.e1rm - a.e1rm)
    .slice(0, 5);
  return { workouts: done.length, hours: Math.round(minutes / 60), tonnage: Math.round(tonnage), streak, bestStreak: best, lifts };
}

// Interval timer (HIIT, Tabata, EMOM): a list of timed phases worked out from the settings, and
// where the clock is in it. Time is counted from timestamps, so it stays right if the phone is
// busy or the screen sleeps for a moment.

export interface IntervalSettings {
  work: number;
  rest: number;
  rounds: number;
  /** A short count-in before the first round, seconds. */
  prepare: number;
}

export const PRESETS: { id: string; name: string; sub: string; s: IntervalSettings }[] = [
  { id: "tabata", name: "Tabata", sub: "20 s on, 10 s off × 8", s: { work: 20, rest: 10, rounds: 8, prepare: 10 } },
  { id: "hiit40", name: "HIIT 40/20", sub: "40 s on, 20 s off × 10", s: { work: 40, rest: 20, rounds: 10, prepare: 10 } },
  { id: "hiit30", name: "HIIT 30/30", sub: "30 s on, 30 s off × 12", s: { work: 30, rest: 30, rounds: 12, prepare: 10 } },
  { id: "emom", name: "EMOM 10", sub: "Every minute on the minute × 10", s: { work: 60, rest: 0, rounds: 10, prepare: 10 } },
];

export type PhaseKind = "prepare" | "work" | "rest";
export interface Phase {
  kind: PhaseKind;
  round: number;
  seconds: number;
}

export function phases(s: IntervalSettings): Phase[] {
  const out: Phase[] = [];
  if (s.prepare > 0) out.push({ kind: "prepare", round: 0, seconds: s.prepare });
  for (let r = 1; r <= s.rounds; r++) {
    out.push({ kind: "work", round: r, seconds: s.work });
    if (s.rest > 0 && r < s.rounds) out.push({ kind: "rest", round: r, seconds: s.rest });
  }
  return out;
}

export const totalSeconds = (s: IntervalSettings) => phases(s).reduce((a, p) => a + p.seconds, 0);

/** Where the clock is after `elapsed` seconds: the phase, seconds left in it, and whether it's over. */
export function at(list: Phase[], elapsed: number): { index: number; phase: Phase; left: number; done: boolean } {
  let t = 0;
  for (let i = 0; i < list.length; i++) {
    if (elapsed < t + list[i].seconds) return { index: i, phase: list[i], left: Math.ceil(t + list[i].seconds - elapsed), done: false };
    t += list[i].seconds;
  }
  const last = list[list.length - 1];
  return { index: list.length - 1, phase: last, left: 0, done: true };
}

/** Seconds of actual work, for the calories. */
export const workSeconds = (s: IntervalSettings) => s.work * s.rounds;

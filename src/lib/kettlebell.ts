// Kettlebell · 28 days: one bell, a complex a day. Each workout is a run of moves done back to
// back with no rest (one round), repeated for a few rounds with a rest between them. Three
// complexes take turns; each week adds a move and a round, so the last week is the full complex.

/** Bells people usually own, in kg. */
export const KB_WEIGHTS = [8, 12, 16, 20, 24] as const;

export interface KbState {
  /** The bell, in kg. */
  kg: number;
}

export type KbComplexId = "power" | "squatPress" | "control";

export interface KbComplex {
  id: KbComplexId;
  title: string;
  /** Moves in order; the first few are used early on, all of them in the last week. */
  moves: { name: string; reps: number; hold?: boolean }[];
}

// Reps are per side for one-arm moves (clean, snatch, press, row, windmill, get-up, lunge).
export const KB_COMPLEXES: KbComplex[] = [
  {
    id: "power",
    title: "Power complex",
    moves: [
      { name: "Kettlebell deadlift", reps: 5 },
      { name: "Kettlebell swing", reps: 10 },
      { name: "One-Arm Kettlebell Clean", reps: 5 },
      { name: "Kettlebell high pull", reps: 5 },
      { name: "Kettlebell push press", reps: 5 },
      { name: "Kettlebell snatch", reps: 5 },
      { name: "Kettlebell thruster", reps: 5 },
      { name: "Push-up", reps: 10 },
    ],
  },
  {
    id: "squatPress",
    title: "Squat and press complex",
    moves: [
      { name: "Kettlebell goblet squat", reps: 8 },
      { name: "One-Arm Kettlebell Clean", reps: 5 },
      { name: "Kettlebell overhead press", reps: 5 },
      { name: "Kettlebell front-rack reverse lunge", reps: 5 },
      { name: "Kettlebell bent-over row", reps: 8 },
      { name: "Kettlebell thruster", reps: 5 },
      { name: "Kettlebell halo", reps: 5 },
      { name: "Kettlebell swing", reps: 15 },
    ],
  },
  {
    id: "control",
    title: "Strength and control complex",
    moves: [
      { name: "Kettlebell Romanian deadlift", reps: 8 },
      { name: "Kettlebell bent-over row", reps: 8 },
      { name: "Kettlebell halo", reps: 5 },
      { name: "Kettlebell floor press", reps: 8 },
      { name: "Kettlebell windmill", reps: 3 },
      { name: "Suitcase carry", reps: 30, hold: true },
      { name: "Turkish get-up", reps: 1 },
      { name: "Kettlebell swing", reps: 10 },
    ],
  },
];

/** Moves and rounds in each week (week 1 to 4, then the last workout is the full complex). */
const WEEKS: { moves: number; rounds: number; rest: number }[] = [
  { moves: 5, rounds: 3, rest: 150 },
  { moves: 6, rounds: 4, rest: 150 },
  { moves: 7, rounds: 4, rest: 120 },
  { moves: 8, rounds: 5, rest: 120 },
];

export interface KbDay {
  complex: KbComplex;
  moves: KbComplex["moves"];
  rounds: number;
  /** Rest between rounds, in seconds. */
  rest: number;
  /** The last workout: every move, every round. */
  final: boolean;
}

/** Workout `i` (0-based) of `total`. */
export function kbDay(i: number, total: number, perWeek: number): KbDay {
  const final = i >= total - 1;
  const week = Math.min(WEEKS.length - 1, Math.floor(i / perWeek));
  const w = final ? WEEKS[WEEKS.length - 1] : WEEKS[week];
  // The last workout is always the power complex, done in full.
  const complex = final ? KB_COMPLEXES[0] : KB_COMPLEXES[i % KB_COMPLEXES.length];
  return { complex, moves: complex.moves.slice(0, w.moves), rounds: w.rounds, rest: w.rest, final };
}

/** A bell to start with: lighter for someone new to lifting, heavier for men. */
export function suggestKg(p: { sex?: string; experience?: string }): number {
  const male = p.sex === "male";
  if (p.experience === "beginner") return male ? 12 : 8;
  if (p.experience === "advanced") return male ? 24 : 16;
  return male ? 16 : 12;
}

/** The weeks, for the plan overview: moves in a round and rounds. */
export const KB_WEEKS = WEEKS.map(({ moves, rounds }) => ({ moves, rounds }));

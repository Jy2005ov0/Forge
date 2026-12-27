import { fmtW } from "./units";
// "Set done" from a notification (and so from a paired watch): tick the next set of the running
// workout without opening the app, start the rest, and say what the next set is.
import { t } from "../i18n";
import { exName } from "../i18n/exercises";
import type { WorkoutSession } from "./types";

export interface NextSet {
  exId: string;
  /** Position of the set in the exercise's list. */
  index: number;
  name: string;
  kg: number;
  reps: number;
  /** Its number among the exercise's sets, and how many there are. */
  n: number;
  of: number;
}

/** The first set not done yet, in the order of the workout. */
export function nextSet(s: WorkoutSession): NextSet | null {
  const left = (e: WorkoutSession["exercises"][number]) => e.kind === "strength" && !!e.sets && e.sets.some((x) => !x.done);
  for (const first of s.exercises) {
    if (!left(first)) continue;
    // A superset or circuit goes round by round: the first in the group with the fewest sets done.
    const doneOf = (e: typeof first) => e.sets!.filter((x) => x.done).length;
    const group = first.group ? s.exercises.filter((e) => e.group === first.group && left(e)) : [first];
    const round = Math.min(...group.map(doneOf));
    const e = group.find((g) => doneOf(g) === round)!;
    const index = e.sets!.findIndex((x) => !x.done);
    const set = e.sets![index];
    return { exId: e.id, index, name: e.name, kg: set.weightKg, reps: set.reps, n: index + 1, of: e.sets!.length };
  }
  return null;
}

/**
 * Tick the next set. The rest that follows is the exercise's (90 s if the plan gives none), and none
 * inside a superset, after a warm-up set or before a drop set, as in the app.
 */
export function markNextDone(s: WorkoutSession): { session: WorkoutSession; done: NextSet; restSec: number | null } | null {
  const done = nextSet(s);
  if (!done) return null;
  const pos = s.exercises.findIndex((e) => e.id === done.exId);
  const ex = s.exercises[pos];
  const sets = ex.sets!.map((x, i) => (i === done.index ? { ...x, done: true } : x));
  const set = sets[done.index];
  // Inside a superset or circuit, rest only once the round is done.
  const inSuperset = !!ex.group && s.exercises.slice(pos + 1).some((e) => e.group === ex.group && e.sets?.[done.index] && !e.sets[done.index].done);
  const restSec = inSuperset || set.warmup || sets[done.index + 1]?.kind === "drop" ? null : (ex.restSec ?? 90);
  return { session: { ...s, exercises: s.exercises.map((e, i) => (i === pos ? { ...e, sets } : e)) }, done, restSec };
}

/** "Bench press · 62.5 kg × 8 · set 2 of 4", or that every set is done. */
export function nextSetText(n: NextSet | null) {
  if (!n) return t("Every set done. Tap Finish when you're done.");
  return n.kg > 0
    ? t("{name} · {w} × {reps} · set {n} of {of}", { name: exName(n.name), w: fmtW(n.kg), reps: n.reps, n: n.n, of: n.of })
    : t("{name} · {reps} reps · set {n} of {of}", { name: exName(n.name), reps: n.reps, n: n.n, of: n.of });
}

// The rest countdown, shared by the workout screen and the notification buttons.
export type Rest = { endsAt: number; total: number } | null;
let current: Rest = null;
const listeners = new Set<(r: Rest) => void>();
export const getRest = () => current;
export function setRestTimer(r: Rest) {
  current = r;
  listeners.forEach((fn) => fn(r));
}
export function onRest(fn: (r: Rest) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

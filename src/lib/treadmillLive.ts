import { useSyncExternalStore } from "react";
import { clampIncline, clampSpeed, easier, PRESETS, type Segment } from "./treadmill";

// The treadmill walk in progress. It lives outside the screen (and in localStorage), so leaving
// Train or the app reloading doesn't lose it.
//
// What was walked is worked out from the plan and the changes made on the way: each step of the
// plan, with any speed or incline changes made during that step from the moment they were made.
// A free walk is a plan of one very long step.

export interface Change {
  /** Seconds into the walk. */
  at: number;
  step: number;
  kmh: number;
  incline: number;
}

export interface LiveWalk {
  preset?: string;
  plan: Segment[];
  free: boolean;
  startedAt: number;
  /** Total milliseconds spent paused before the current pause. */
  pausedMs: number;
  pausedAt: number | null;
  changes: Change[];
}

const KEY = "forge:treadmill-live";
const FREE_SECONDS = 6 * 3600;

let live: LiveWalk | null = load();
const subs = new Set<() => void>();

function load(): LiveWalk | null {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LiveWalk) : null;
  } catch {
    return null;
  }
}
function set(next: LiveWalk | null) {
  live = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: it still works until the app closes.
  }
  subs.forEach((f) => f());
}

export const getLive = () => live;
export function useLive() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => live,
    () => live,
  );
}

export function elapsed(w: LiveWalk, now = Date.now()) {
  return Math.max(0, ((w.pausedAt ?? now) - w.startedAt - w.pausedMs) / 1000);
}

/** Start a guided walk, or a free one at this speed and incline. */
export function startWalk(opts: { preset: string } | { kmh: number; incline: number }, now = Date.now()) {
  if ("preset" in opts) {
    const p = PRESETS.find((x) => x.id === opts.preset) ?? PRESETS[0];
    set({ preset: p.id, plan: p.segments.map((s) => ({ ...s })), free: false, startedAt: now, pausedMs: 0, pausedAt: null, changes: [] });
  } else {
    set({ plan: [{ sec: FREE_SECONDS, kmh: clampSpeed(opts.kmh), incline: clampIncline(opts.incline) }], free: true, startedAt: now, pausedMs: 0, pausedAt: null, changes: [] });
  }
}

/** Which step it's on, and the speed and incline right now. */
export function current(w: LiveWalk, now = Date.now()) {
  const el = elapsed(w, now);
  let t = 0;
  let step = w.plan.length - 1;
  for (let i = 0; i < w.plan.length; i++) {
    if (el < t + w.plan[i].sec) {
      step = i;
      break;
    }
    t += w.plan[i].sec;
  }
  const base = w.plan[step];
  const last = [...w.changes].reverse().find((c) => c.step === step && c.at <= el);
  const done = !w.free && el >= w.plan.reduce((a, s) => a + s.sec, 0);
  return { step, stepStart: t, left: t + base.sec - el, kmh: last?.kmh ?? base.kmh, incline: last?.incline ?? base.incline, elapsed: el, done };
}

/** Everything walked so far, as stretches at one speed and incline. */
export function walked(w: LiveWalk, now = Date.now()): Segment[] {
  const el = elapsed(w, now);
  const out: Segment[] = [];
  let t = 0;
  for (let i = 0; i < w.plan.length && t < el; i++) {
    const end = Math.min(t + w.plan[i].sec, el);
    let from = t;
    let kmh = w.plan[i].kmh;
    let incline = w.plan[i].incline;
    for (const c of w.changes.filter((c) => c.step === i && c.at < end)) {
      if (c.at > from) out.push({ sec: c.at - from, kmh, incline });
      from = Math.max(from, c.at);
      kmh = c.kmh;
      incline = c.incline;
    }
    if (end > from) out.push({ sec: end - from, kmh, incline });
    t += w.plan[i].sec;
  }
  // Join stretches that ended up the same.
  return out.reduce<Segment[]>((a, s) => {
    const p = a[a.length - 1];
    if (p && p.kmh === s.kmh && p.incline === s.incline) p.sec += s.sec;
    else a.push({ ...s });
    return a;
  }, []);
}

function change(f: (kmh: number, incline: number) => [number, number], now = Date.now()) {
  if (!live) return;
  const c = current(live, now);
  const [kmh, incline] = f(c.kmh, c.incline);
  if (kmh === c.kmh && incline === c.incline) return;
  set({ ...live, changes: [...live.changes, { at: c.elapsed, step: c.step, kmh: clampSpeed(kmh), incline: clampIncline(incline) }] });
}
export const setSpeed = (kmh: number, now?: number) => change((_, i) => [clampSpeed(kmh), i], now);
export const setIncline = (incline: number, now?: number) => change((k) => [k, clampIncline(incline)], now);

/** "Too hard": this step and the rest of the plan a notch easier. */
export function tooHard(now = Date.now()) {
  if (!live) return;
  const c = current(live, now);
  const e = easier({ sec: 0, kmh: c.kmh, incline: c.incline });
  const plan = live.plan.map((s, i) => (i > c.step ? easier(s) : s));
  set({ ...live, plan, changes: [...live.changes, { at: c.elapsed, step: c.step, kmh: e.kmh, incline: e.incline }] });
}

export function pauseWalk(now = Date.now()) {
  if (live && live.pausedAt === null) set({ ...live, pausedAt: now });
}
export function resumeWalk(now = Date.now()) {
  if (live && live.pausedAt !== null) set({ ...live, pausedMs: live.pausedMs + (now - live.pausedAt), pausedAt: null });
}
export const endWalk = () => set(null);

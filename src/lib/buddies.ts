import { cardioPoints } from "./hrZones";
import { addDays, logStreak, workoutWeekStreak } from "./progress";
import type { AppState } from "./store";

// Workout buddies without accounts or a server: each person shares a buddy code (by WhatsApp,
// Telegram, anything) holding a snapshot of their training, and friends paste it into Forge.
// Sharing a fresh code updates the snapshot on the friend's phone.

export interface BuddyCard {
  v: 1;
  /** Stays the same for a person, so a new code updates them instead of adding a copy. */
  id: string;
  name: string;
  /** When the code was made (ms). */
  at: number;
  weekStreak: number;
  logStreak: number;
  weekWorkouts: number;
  weekMinutes: number;
  cardio: number;
  last?: { title: string; date: string };
}

export interface Buddy {
  id: string;
  card: BuddyCard;
  addedAt: number;
}

const PREFIX = "FORGE-BUDDY:";

export function myCard(s: Pick<AppState, "profile" | "sessions" | "log">, id: string, today: string, now = Date.now()): BuddyCard {
  const from = addDays(today, -6);
  const week = s.sessions.filter((x) => x.endedAt && x.date >= from && x.date <= today);
  const last = [...s.sessions].filter((x) => x.endedAt).sort((a, b) => b.startedAt - a.startedAt)[0];
  return {
    v: 1,
    id,
    name: s.profile.name.trim().split(/\s+/)[0] || "Forge friend",
    at: now,
    weekStreak: workoutWeekStreak(s.sessions, today),
    logStreak: logStreak(s.log, today),
    weekWorkouts: week.length,
    weekMinutes: Math.round(week.reduce((a, x) => a + (x.endedAt! - x.startedAt) / 60000, 0)),
    cardio: cardioPoints(s.sessions, from, today),
    last: last ? { title: last.title, date: last.date } : undefined,
  };
}

const toB64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

export const encodeCard = (c: BuddyCard) => PREFIX + toB64(JSON.stringify(c));

/** A buddy card from pasted text (the code can be anywhere in a message), or null. */
export function decodeCard(text: string): BuddyCard | null {
  const m = text.match(/FORGE-BUDDY:([A-Za-z0-9_-]+)/);
  if (!m) return null;
  try {
    const c = JSON.parse(fromB64(m[1])) as BuddyCard;
    if (c.v !== 1 || typeof c.id !== "string" || typeof c.name !== "string" || typeof c.at !== "number") return null;
    const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(Math.round(x), 100000) : 0);
    return {
      v: 1,
      id: c.id.slice(0, 40),
      name: c.name.slice(0, 40),
      at: c.at,
      weekStreak: n(c.weekStreak),
      logStreak: n(c.logStreak),
      weekWorkouts: n(c.weekWorkouts),
      weekMinutes: n(c.weekMinutes),
      cardio: n(c.cardio),
      last: c.last && typeof c.last.title === "string" && typeof c.last.date === "string" ? { title: c.last.title.slice(0, 60), date: c.last.date.slice(0, 10) } : undefined,
    };
  } catch {
    return null;
  }
}

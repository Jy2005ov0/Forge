import { version } from "../../package.json";

// A small on-device record of crashes and errors, so a user can send it when something goes wrong.
// Nothing leaves the phone unless they share it. Kept to the last 20 entries.

export interface CrashEntry {
  at: string;
  version: string;
  where: string;
  message: string;
  stack?: string;
}

const KEY = "forge:crash-log";
const MAX = 20;
const VERSION = version;

export function readCrashLog(): CrashEntry[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function recordCrash(where: string, err: unknown) {
  const e = err instanceof Error ? err : new Error(String(err));
  const entry: CrashEntry = {
    at: new Date().toISOString(),
    version: VERSION,
    where,
    message: e.message.slice(0, 300),
    // The first few lines are enough to find it; no personal data is in a stack.
    stack: e.stack?.split("\n").slice(0, 6).join("\n"),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify([...readCrashLog(), entry].slice(-MAX)));
  } catch {
    // Storage full or blocked: nothing to do.
  }
}

export function clearCrashLog() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** A plain-text report to share, with the device and app version. */
export function crashReport(): string {
  const list = readCrashLog();
  const head = [`Forge ${VERSION}`, `Device: ${navigator.userAgent}`, `Entries: ${list.length}`, ""];
  return [...head, ...list.map((c) => `[${c.at}] ${c.where} (v${c.version})\n${c.message}\n${c.stack ?? ""}\n`)].join("\n");
}

/** Catch errors that happen outside React too (timers, promises). */
export function startCrashLog() {
  if (typeof window === "undefined") return;
  window.addEventListener("error", (e) => recordCrash("window", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => recordCrash("promise", e.reason));
}

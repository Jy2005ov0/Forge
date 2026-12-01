import { BleClient, numberToUUID } from "@capacitor-community/bluetooth-le";
import { useSyncExternalStore } from "react";
import { t } from "../i18n";
import { maxHrOf, parseHeartRate, summarize } from "./hrZones";
import { isNative } from "./platform";
import { actions, getState, subscribe } from "./store";

// Live heart rate from a band, watch or chest strap over Bluetooth, using the standard Heart Rate
// service that Xiaomi Smart Band ("Heart rate broadcast"), Amazfit, Garmin, Huawei, Coros, Polar and
// most chest straps send. Readings are kept in memory while connected; when a workout ends, the
// readings from its time become its heart-rate summary (average, peak, time in each zone).

const HR_SERVICE = numberToUUID(0x180d);
const HR_MEASUREMENT = numberToUUID(0x2a37);

export type HeartStatus = "off" | "connecting" | "on" | "lost";
export interface HeartSnapshot {
  status: HeartStatus;
  bpm: number | null;
  /** When the last reading came in. */
  at: number;
  name?: string;
}

let snap: HeartSnapshot = { status: "off", bpm: null, at: 0 };
/** [ms, bpm], oldest first: the last 6 hours. */
let readings: [number, number][] = [];
const listeners = new Set<() => void>();
const emit = (next: Partial<HeartSnapshot>) => {
  snap = { ...snap, ...next };
  listeners.forEach((l) => l());
};
const sub = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const heartSnapshot = () => snap;
export function useHeart(): HeartSnapshot {
  return useSyncExternalStore(sub, heartSnapshot, heartSnapshot);
}

/** Readings between two times (ms). */
export const readingsBetween = (from: number, to: number) => readings.filter(([at]) => at >= from && at <= to);

function onReading(bpm: number, at = Date.now()) {
  readings.push([at, bpm]);
  if (readings.length > 1 && readings[readings.length - 2][0] > at) readings.sort((a, b) => a[0] - b[0]);
  if (readings.length > 1 && at - readings[0][0] > 6 * 3600_000) readings = readings.filter(([x]) => at - x <= 6 * 3600_000);
  emit({ bpm, at, status: "on" });
}

/** Whether this phone or browser can talk to Bluetooth bands. */
export const bluetoothSupported = () => isNative || (typeof navigator !== "undefined" && "bluetooth" in navigator) || !!(globalThis as { __forgeHr?: unknown }).__forgeHr;

let initialized = false;
async function init() {
  if (initialized) return;
  await BleClient.initialize({ androidNeverForLocation: true });
  initialized = true;
}

async function listen(deviceId: string, name: string) {
  emit({ status: "connecting", name });
  await BleClient.connect(deviceId, () => {
    emit({ status: "lost" });
    // Try to come back by itself (out of range for a moment, a dropped connection).
    setTimeout(() => {
      if (getState().devices.band?.id === deviceId && snap.status === "lost") void listen(deviceId, name).catch(() => emit({ status: "lost" }));
    }, 5000);
  });
  await BleClient.startNotifications(deviceId, HR_SERVICE, HR_MEASUREMENT, (v) => {
    const bpm = parseHeartRate(v);
    if (bpm) onReading(bpm);
  });
  emit({ status: "on" });
}

/** Look for a band or strap sending heart rate, and pair with the one the person picks. */
export async function pairBand(): Promise<{ ok: true; name: string } | { ok: false; message: string }> {
  // Tests stand in for a real band.
  const fake = (globalThis as { __forgeHr?: { name: string } }).__forgeHr;
  if (fake) {
    actions.setDevices({ band: { id: "test-band", name: fake.name } });
    emit({ status: "on", name: fake.name });
    return { ok: true, name: fake.name };
  }
  try {
    await init();
    const device = await BleClient.requestDevice({ services: [HR_SERVICE] });
    const name = device.name || t("Heart-rate band");
    await listen(device.deviceId, name);
    actions.setDevices({ band: { id: device.deviceId, name } });
    return { ok: true, name };
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    emit({ status: getState().devices.band ? "lost" : "off" });
    if (/cancel/i.test(msg)) return { ok: false, message: "" };
    return { ok: false, message: msg };
  }
}

/** Forget the paired band. */
export async function forgetBand() {
  const id = getState().devices.band?.id;
  actions.setDevices({ band: undefined });
  emit({ status: "off", bpm: null, name: undefined });
  if (id && id !== "test-band") await BleClient.disconnect(id).catch(() => {});
}

/** Reconnect to the paired band (on opening the app or tapping "Connect"). */
export async function reconnectBand() {
  const band = getState().devices.band;
  if (!band || band.id === "test-band" || snap.status === "on" || snap.status === "connecting") return;
  try {
    await init();
    await listen(band.id, band.name);
  } catch {
    emit({ status: "lost", name: band.name });
  }
}

/** When a workout ends, give it the heart rate recorded during it. */
function attachToFinishedWorkouts() {
  const s = getState();
  const maxHr = maxHrOf(s.profile);
  for (const w of s.sessions) {
    if (!w.endedAt || w.hr || w.healthId || Date.now() - w.endedAt > 6 * 3600_000) continue;
    const r = readingsBetween(w.startedAt, w.endedAt);
    if (r.length < 10) continue;
    const hr = summarize(r, maxHr);
    if (hr) actions.updateSession(w.id, (x) => ({ ...x, hr }));
  }
}

let started = false;
/** Start once: reconnect to the paired band, and summarise workouts as they finish. */
export function startHeartRate() {
  if (started) return;
  started = true;
  if (isNative) void reconnectBand();
  let prev = getState().sessions;
  subscribe(() => {
    const s = getState().sessions;
    if (s !== prev && readings.length) attachToFinishedWorkouts();
    prev = s;
  });
  // Tests: window.__forgeHrPush(bpm, msAgo?) adds a reading.
  (globalThis as { __forgeHrPush?: (bpm: number, msAgo?: number) => void }).__forgeHrPush = (bpm, msAgo = 0) => {
    onReading(bpm, Date.now() - msAgo);
    attachToFinishedWorkouts();
  };
}

import { BleClient, numberToUUID } from "@capacitor-community/bluetooth-le";
import { useSyncExternalStore } from "react";
import { t } from "../i18n";
import { maxHrOf, parseHeartRate, summarize } from "./hrZones";
import { isNative, platform } from "./platform";
import { actions, getState, subscribe } from "./store";

// Live heart rate from a band, watch or chest strap over Bluetooth, using the standard Heart Rate
// service that Xiaomi Smart Band ("Heart rate broadcast"), Amazfit, Garmin, Huawei, Coros, Polar and
// most chest straps send. Readings are kept in memory while connected; when a workout ends, the
// readings from its time become its heart-rate summary (average, peak, time in each zone).

const HR_SERVICE = numberToUUID(0x180d);
const HR_MEASUREMENT = numberToUUID(0x2a37);
// Xiaomi's own services (Mi Fitness, Zepp): used only to list a band that's already connected to the
// phone; iOS lists connected devices by service, and such a band stops advertising.
const XIAOMI_SERVICES = [0xfe95, 0xfee0, 0xfee1].map(numberToUUID);

/**
 * Bands known not to broadcast heart rate: Xiaomi / Mi / Redmi bands up to 9 (and 9 Pro). The 10 and
 * 10 Pro added Heart rate broadcast.
 */
export function cantBroadcast(name: string): boolean {
  const m = /(?:xiaomi\s+smart\s+band|mi\s+(?:smart\s+)?band|redmi\s+(?:smart\s+)?band)\s*(\d+)?/i.exec(name);
  if (!m) return false;
  return !m[1] || Number(m[1]) <= 9;
}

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

/** The device connected but has no Heart Rate service (e.g. a Xiaomi Smart Band 9, or broadcast off). */
class NoHeartRate extends Error {}
const sameUuid = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function listen(deviceId: string, name: string, check = false) {
  emit({ status: "connecting", name });
  await BleClient.connect(deviceId, () => {
    emit({ status: "lost" });
    // Try to come back by itself (out of range for a moment, a dropped connection).
    setTimeout(() => {
      if (getState().devices.band?.id === deviceId && snap.status === "lost") void listen(deviceId, name).catch(() => emit({ status: "lost" }));
    }, 5000);
  });
  if (check) {
    const services = await BleClient.getServices(deviceId);
    if (!services.some((x) => sameUuid(x.uuid, HR_SERVICE))) {
      await BleClient.disconnect(deviceId).catch(() => {});
      throw new NoHeartRate();
    }
  }
  await BleClient.startNotifications(deviceId, HR_SERVICE, HR_MEASUREMENT, (v) => {
    const bpm = parseHeartRate(v);
    if (bpm) onReading(bpm);
  });
  emit({ status: "on" });
}

/** A device found while looking for bands. */
export interface FoundBand {
  id: string;
  name: string;
  /** It says it sends heart rate (the standard Heart Rate service). */
  hr: boolean;
  /** Already connected to this phone (e.g. through Mi Fitness), or paired in Bluetooth settings. */
  connected: boolean;
  /** A model known not to broadcast heart rate (Xiaomi Smart Band 9 / 9 Pro and older). */
  noBroadcast?: boolean;
  rssi?: number;
}
type FakeHr = { name: string; devices?: FoundBand[] };
const fakeHr = () => (globalThis as { __forgeHr?: FakeHr }).__forgeHr;

/** Whether pairing uses Forge's own list (on the phone) rather than the browser's chooser. */
export const ownPicker = () => isNative || !!fakeHr()?.devices;

/** Best first: sends heart rate, then already connected, then the strongest signal. */
export const rankBands = (list: FoundBand[]) =>
  [...list].sort((a, b) => Number(b.hr) - Number(a.hr) || Number(!a.noBroadcast) - Number(!b.noBroadcast) || Number(b.connected) - Number(a.connected) || (b.rssi ?? -999) - (a.rssi ?? -999) || a.name.localeCompare(b.name));

/**
 * Look for bands and watches: the ones already connected to the phone (a band connected to its own
 * app stops advertising, so a scan alone never finds it), the ones paired in Bluetooth settings
 * (Android), and anything nearby. Calls `onList` as the list grows; returns a function that stops.
 */
export async function findBands(onList: (list: FoundBand[]) => void): Promise<() => Promise<void>> {
  const found = new Map<string, FoundBand>();
  const add = (b: FoundBand) => {
    b = { ...b, noBroadcast: !b.hr && cantBroadcast(b.name) };
    const old = found.get(b.id);
    found.set(b.id, old ? { ...old, ...b, hr: old.hr || b.hr, connected: old.connected || b.connected, name: b.name || old.name } : b);
    onList(rankBands([...found.values()]));
  };
  const fake = fakeHr();
  if (fake?.devices) {
    fake.devices.forEach(add);
    return async () => {};
  }
  await init();
  // Connected to this phone and sending heart rate (iOS only returns devices with the service asked for).
  for (const d of await BleClient.getConnectedDevices([HR_SERVICE]).catch(() => []))
    add({ id: d.deviceId, name: d.name || t("Heart-rate band"), hr: platform === "ios", connected: true });
  // A Xiaomi band connected to Mi Fitness (shown so it can be explained, even without heart rate).
  if (platform === "ios")
    for (const d of await BleClient.getConnectedDevices(XIAOMI_SERVICES).catch(() => []))
      add({ id: d.deviceId, name: d.name || "Xiaomi band", hr: false, connected: true });
  else
    for (const d of await BleClient.getConnectedDevices([]).catch(() => [])) if (d.name) add({ id: d.deviceId, name: d.name, hr: false, connected: true });
  if (platform === "android") {
    for (const d of await BleClient.getBondedDevices().catch(() => [])) if (d.name) add({ id: d.deviceId, name: d.name, hr: false, connected: true });
  }
  let scanning = true;
  await BleClient.requestLEScan({}, (r) => {
    const name = r.localName || r.device.name;
    const hr = !!r.uuids?.some((u) => sameUuid(u, HR_SERVICE));
    if (!name && !hr) return; // nameless beacons, TVs, earbuds' second half…
    add({ id: r.device.deviceId, name: name || t("Heart-rate band"), hr, connected: false, rssi: r.rssi });
  });
  const timer = setTimeout(() => void stop(), 15_000);
  async function stop() {
    if (!scanning) return;
    scanning = false;
    clearTimeout(timer);
    await BleClient.stopLEScan().catch(() => {});
  }
  return stop;
}

/** Connect to the band picked from the list, if it sends heart rate. */
export async function pairWith(b: FoundBand): Promise<{ ok: true; name: string } | { ok: false; message: string }> {
  const fake = fakeHr();
  if (fake?.devices) {
    if (!b.hr) return { ok: false, message: noHrMessage(b.name, b.noBroadcast) };
    actions.setDevices({ band: { id: "test-band", name: b.name } });
    emit({ status: "on", name: b.name });
    return { ok: true, name: b.name };
  }
  // Don't connect to a band that can't send heart rate (and might upset its own app's connection).
  if (b.noBroadcast) return { ok: false, message: noHrMessage(b.name, true) };
  try {
    await init();
    await listen(b.id, b.name, true);
    actions.setDevices({ band: { id: b.id, name: b.name } });
    return { ok: true, name: b.name };
  } catch (e) {
    emit({ status: getState().devices.band ? "lost" : "off", name: getState().devices.band?.name });
    if (e instanceof NoHeartRate) return { ok: false, message: noHrMessage(b.name, b.noBroadcast) };
    return { ok: false, message: t("Couldn't connect: {msg}", { msg: (e as Error).message ?? String(e) }) };
  }
}

function noHrMessage(name: string, known = false): string {
  const iphone = platform === "ios" || !!(globalThis as { __forgeIos?: boolean }).__forgeIos;
  if (known)
    return iphone
      ? t("{name} doesn't have Heart rate broadcast, so it only sends heart rate to Mi Fitness, not to other apps. For live heart rate in Forge, use a band or watch with broadcast (Xiaomi Smart Band 10 or 10 Pro, many Amazfit, Huawei, Garmin and Coros watches) or a chest strap.", { name })
      : t("{name} doesn't have Heart rate broadcast, so it can't send heart rate live. Its heart rate still comes in after a workout through Health Connect (turn on Sync with Health Connect above).", { name });
  return t("{name} doesn't share heart rate over Bluetooth. If it has Heart rate broadcast, turn it on in the band's settings and try again.", { name });
}

/** Look for a band or strap sending heart rate with the browser's chooser, and pair with the one picked. */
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

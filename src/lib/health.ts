import { Health, type HealthDataType, type HealthSample, type Workout, type WorkoutType } from "@capgo/capacitor-health";
import { t } from "../i18n";
import { maxHrOf, summarize } from "./hrZones";
import { isNative, platform } from "./platform";
import { addDays } from "./progress";
import { actions, getState, subscribe, todayKey, uid } from "./store";
import type { WorkoutSession } from "./types";

// Apple Health (iPhone) and Health Connect (Android) are where watches and bands put what they
// measure: Mi Fitness (Xiaomi Smart Band), Zepp (Amazfit), Huawei Health, Samsung Health, Garmin
// Connect, Fitbit and the Apple Watch all write there. Forge reads steps, sleep, resting heart rate,
// weight and workouts from it, and writes the weight you log.

const READ: HealthDataType[] = ["steps", "sleep", "heartRate", "restingHeartRate", "weight", "workouts"];
const WRITE: HealthDataType[] = ["weight"];
const OWN = /forge|com\.forgetraining\.app/i;

/** On iPhone Forge doesn't use Apple Health (removed: a sideloaded app can't get the permission). Tests: window.__forgeIos. */
export const onIphone = () => platform === "ios" || !!(globalThis as { __forgeIos?: boolean }).__forgeIos;
/** Whether health-app sync is offered here: Health Connect on Android (and the web, for tests). */
export const healthOffered = () => !onIphone();

/** "Apple Health" or "Health Connect", by platform. */
export const healthAppName = () => (platform === "ios" ? "Apple Health" : "Health Connect");

/** Whether the phone has Apple Health / Health Connect. Tests can pretend with window.__forgeHealth. */
export async function healthAvailable(): Promise<{ ok: boolean; reason?: string }> {
  if (fake()) return { ok: true };
  if (!isNative) return { ok: false, reason: t("Open Forge on your phone to connect {app}.", { app: t("Apple Health or Health Connect") }) };
  try {
    const r = await Health.isAvailable();
    if (r.available) return { ok: true };
    return {
      ok: false,
      reason:
        platform === "android"
          ? t("Install Health Connect from the Play Store (it's built into Android 14 and newer), then try again.")
          : t("Apple Health isn't available on this device."),
    };
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
}

/** Ask for permission and switch syncing on. */
export async function connectHealth(): Promise<{ ok: boolean; message?: string }> {
  if (!healthOffered()) return { ok: false };
  const avail = await healthAvailable();
  if (!avail.ok) return { ok: false, message: avail.reason };
  try {
    const f = fake();
    if (!f) await Health.requestAuthorization({ read: READ, write: WRITE, requestHistoryAccess: false });
    else await f.requestAuthorization?.();
    actions.setDevices({ health: true });
    const n = await syncHealth(true);
    return { ok: true, message: n.summary };
  } catch (e) {
    return { ok: false, message: (e as Error).message ?? String(e) };
  }
}

export function disconnectHealth() {
  actions.setDevices({ health: false, healthSyncAt: undefined });
}

/** Open Health Connect's own settings (Android), where access can be changed. */
export async function openHealthSettings() {
  if (platform === "android") await Health.openHealthConnectSettings().catch(() => {});
}

// ── Turning samples into days ────────────────────────────

const iso = (key: string, h = 0) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, h).toISOString();
};

/** Hours asleep for each wake-up day, from sleep samples (in-bed and awake time left out). */
export function sleepByDay(samples: HealthSample[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of samples) {
    const stages = s.stages?.length ? s.stages : [{ startDate: s.startDate, endDate: s.endDate, stage: s.sleepState ?? "asleep" }];
    for (const st of stages) {
      if (st.stage === "inBed" || st.stage === "awake") continue;
      const end = new Date(st.endDate);
      const h = (end.getTime() - new Date(st.startDate).getTime()) / 3600_000;
      if (h <= 0 || h > 16) continue;
      const day = todayKey(end);
      out.set(day, (out.get(day) ?? 0) + h);
    }
  }
  for (const [k, v] of out) out.set(k, Math.round(Math.min(16, v) * 100) / 100);
  return out;
}

const TITLES: Partial<Record<WorkoutType, string>> = {
  running: "Run",
  runningTreadmill: "Treadmill run",
  walking: "Walk",
  hiking: "Hike",
  cycling: "Ride",
  bikingStationary: "Indoor cycling",
  swimming: "Swim",
  swimmingPool: "Pool swim",
  swimmingOpenWater: "Open-water swim",
  yoga: "Yoga",
  pilates: "Pilates",
  highIntensityIntervalTraining: "HIIT workout",
  traditionalStrengthTraining: "Strength training",
  functionalStrengthTraining: "Strength training",
  strengthTraining: "Strength training",
  weightlifting: "Strength training",
  badminton: "Badminton",
  basketball: "Basketball",
  soccer: "Football",
  tennis: "Tennis",
  boxing: "Boxing",
  dance: "Dance",
  elliptical: "Elliptical",
  rowing: "Rowing",
  rowingMachine: "Rowing",
  jumpRope: "Jump rope",
  stairClimbing: "Stairs",
};
const METS: Partial<Record<WorkoutType, number>> = { running: 9.8, runningTreadmill: 9, walking: 3.5, hiking: 6, cycling: 7.5, bikingStationary: 7, swimming: 7, yoga: 2.5, highIntensityIntervalTraining: 8, badminton: 5.5, basketball: 6.5, soccer: 7, tennis: 7.3 };

/** A workout from the watch as a Forge workout (cardio, with its time, calories and distance). */
export function workoutFromHealth(w: Workout, weightKg: number): WorkoutSession {
  const start = new Date(w.startDate).getTime();
  const end = new Date(w.endDate).getTime();
  const minutes = Math.max(1, Math.round((w.duration || (end - start) / 1000) / 60));
  const name = TITLES[w.workoutType] ?? "Workout";
  const met = METS[w.workoutType] ?? 5;
  const kcal = Math.round(w.totalEnergyBurned ?? (met * 3.5 * weightKg * minutes) / 200);
  const distanceM = w.totalDistance && w.totalDistance > 50 ? Math.round(w.totalDistance) : undefined;
  return {
    id: uid(),
    date: todayKey(new Date(start)),
    title: name,
    startedAt: start,
    endedAt: end,
    exercises: [{ id: uid(), exerciseId: `health-${w.workoutType}`, name, kind: "cardio", met, minutes }],
    kcal,
    distanceM,
    movingS: distanceM ? Math.round(w.duration || (end - start) / 1000) : undefined,
    healthId: w.platformId ?? `${w.sourceId ?? w.sourceName ?? ""}@${w.startDate}`,
    source: w.sourceName,
  };
}

let syncing: Promise<{ summary: string }> | null = null;

/**
 * Bring in the last week from Apple Health / Health Connect. Runs when the app opens or comes back
 * to the front (at most every 15 minutes), and on "Sync now".
 */
export function syncHealth(force = false): Promise<{ summary: string }> {
  const s = getState();
  if (!s.devices.health || !healthOffered()) return Promise.resolve({ summary: "" });
  if (!force && s.devices.healthSyncAt && Date.now() - s.devices.healthSyncAt < 15 * 60_000) return Promise.resolve({ summary: "" });
  syncing ??= doSync().finally(() => (syncing = null));
  return syncing;
}

async function doSync(): Promise<{ summary: string }> {
  const api = fake() ?? Health;
  const today = todayKey();
  const from = addDays(today, -7);
  const range = { startDate: iso(from), endDate: new Date().toISOString() };
  const s = getState();
  let workoutsAdded = 0;

  // Steps per day.
  const steps = new Map<string, number>();
  try {
    const r = await api.queryAggregated({ dataType: "steps", ...range, bucket: "day", aggregation: "sum" });
    for (const b of r.samples) steps.set(todayKey(new Date(b.startDate)), Math.round(b.value));
  } catch {
    /* not allowed */
  }
  // Sleep by wake-up day (from the evening before the week starts).
  let sleep = new Map<string, number>();
  try {
    const r = await api.readSamples({ dataType: "sleep", startDate: iso(addDays(from, -1), 12), endDate: range.endDate, limit: 500 });
    sleep = sleepByDay(r.samples);
  } catch {
    /* not allowed */
  }
  // Resting heart rate: the last reading of each day.
  const resting = new Map<string, number>();
  try {
    const r = await api.readSamples({ dataType: "restingHeartRate", ...range, limit: 200, ascending: true });
    for (const x of r.samples) resting.set(todayKey(new Date(x.startDate)), Math.round(x.value));
  } catch {
    /* not allowed */
  }
  for (let d = from; d <= today; d = addDays(d, 1)) {
    if (steps.has(d) || sleep.has(d) || resting.has(d)) actions.setHealthDay(d, { steps: steps.get(d), sleepH: sleep.get(d), restingHr: resting.get(d) });
  }

  // Weight: a day with no weigh-in in Forge takes the watch or scale's last reading.
  try {
    const r = await api.readSamples({ dataType: "weight", startDate: iso(addDays(today, -30)), endDate: range.endDate, limit: 100, ascending: true });
    const byDay = new Map<string, number>();
    for (const x of r.samples) if (!OWN.test(`${x.sourceName ?? ""} ${x.sourceId ?? ""}`)) byDay.set(todayKey(new Date(x.startDate)), x.value);
    for (const [day, kg] of byDay) if (!getState().weights.some((w) => w.date === day) && kg > 20 && kg < 400) actions.logWeight(Math.round(kg * 10) / 10, day, true);
  } catch {
    /* not allowed */
  }

  // Workouts recorded on the watch (Forge's own aren't written there, so nothing comes back twice).
  try {
    const r = await api.queryWorkouts({ ...range, limit: 50, ascending: true });
    const known = new Set(getState().sessions.map((x) => x.healthId).filter(Boolean));
    const maxHr = maxHrOf(s.profile);
    for (const w of r.workouts) {
      if (OWN.test(`${w.sourceName ?? ""} ${w.sourceId ?? ""}`)) continue;
      const session = workoutFromHealth(w, s.profile.weightKg);
      if (known.has(session.healthId) || (session.endedAt ?? 0) - session.startedAt < 3 * 60_000) continue;
      // The same workout already tracked in Forge (it overlaps by more than half): skip it.
      const overlaps = getState().sessions.some((x) => x.endedAt && Math.min(x.endedAt, session.endedAt!) - Math.max(x.startedAt, session.startedAt) > ((session.endedAt! - session.startedAt) / 2));
      if (overlaps) continue;
      try {
        const hr = await api.readSamples({ dataType: "heartRate", startDate: w.startDate, endDate: w.endDate, limit: 2000, ascending: true });
        const sum = summarize(hr.samples.map((x) => [new Date(x.startDate).getTime(), x.value] as [number, number]), maxHr);
        if (sum) session.hr = sum;
      } catch {
        /* no heart rate */
      }
      actions.addSession(session);
      known.add(session.healthId);
      workoutsAdded++;
    }
  } catch {
    /* not allowed */
  }

  actions.setDevices({ healthSyncAt: Date.now() });
  const parts = [
    steps.get(today) ? t("{n} steps today", { n: steps.get(today)!.toLocaleString() }) : "",
    sleep.get(today) ? t("{h} h sleep", { h: sleep.get(today)!.toFixed(1) }) : "",
    workoutsAdded ? workoutsAdded === 1 ? t("1 workout added") : t("{n} workouts added", { n: workoutsAdded }) : "",
  ].filter(Boolean);
  return { summary: parts.join(" · ") };
}

/** Write a weigh-in to Apple Health / Health Connect. */
export async function writeWeight(kg: number, date: string) {
  if (!getState().devices.health || !isNative || !healthOffered()) return;
  await Health.saveSample({ dataType: "weight", value: kg, startDate: iso(date, 8) }).catch(() => {});
}

let started = false;
/** Start once: sync when the app opens and comes back to the front, and send new weigh-ins. */
export function startHealth() {
  if (started) return;
  started = true;
  if (!healthOffered()) {
    // Switched on in an older version: turn it off.
    if (getState().devices.health) actions.setDevices({ health: false, healthSyncAt: undefined });
    return;
  }
  void syncHealth();
  document.addEventListener("visibilitychange", () => !document.hidden && void syncHealth());
  let prev = getState().weights;
  subscribe(() => {
    const w = getState().weights;
    if (w !== prev) {
      const before = new Map(prev.map((x) => [x.id, x.kg]));
      for (const x of w) if (!x.fromHealth && before.get(x.id) !== x.kg && Date.now() - x.createdAt < 60_000) void writeWeight(x.kg, x.date);
    }
    prev = w;
  });
}

// Tests stand in for the phone's health app with window.__forgeHealth.
type Api = Pick<typeof Health, "queryAggregated" | "readSamples" | "queryWorkouts"> & { requestAuthorization?: () => Promise<void> };
const fake = (): Api | undefined => (globalThis as { __forgeHealth?: Api }).__forgeHealth;

import { startWidgetSync } from "./widget";
import { App as CapApp } from "@capacitor/app";
import { LocalNotifications, type LocalNotificationSchema } from "@capacitor/local-notifications";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { t } from "../i18n";
import { planFor, sessionFromPlan, sessionKcal } from "./fitness";
import { isNative, platform } from "./platform";
import { cycleOf, cycleStatus } from "./cycle";
import { haidToday, pillDay, qadaOwed } from "./cycleCare";
import { GLASS_ML, minutesOf, waterGoalMl } from "./progress";
import { sum, targets } from "./nutrition";
import { setLiveRest, syncLiveActivity } from "./liveActivity";
import { withStartWeights } from "./records";
import { markNextDone, nextSet, nextSetText, setRestTimer } from "./setDone";
import { actions, getState, subscribe, todayKey, weekdayOf, type AppState } from "./store";

// ── Notifications ────────────────────────────────────────
// Reminders, the rest timer and the running workout are local notifications. On a paired
// Apple Watch or Wear OS watch the phone's notifications appear on the wrist with their
// action buttons, so "Start workout" and "Finish" work from the watch.

const ID = { meal: 1000, nudge: 1050, water: 1100, gym: 1200, workout: 2000, rest: 3000, restStart: 3001, period: 4000, supplement: 5000, pill: 6000, qada: 6100 };
const GYM_TYPE = "GYM_REMINDER";
const WORKOUT_TYPE = "WORKOUT_RUNNING";

let ready: Promise<boolean> | null = null;
let nudgeTimer: ReturnType<typeof setTimeout> | undefined;

/** Ask for notification permission once and register the action buttons. */
export function notificationsReady(): Promise<boolean> {
  if (!isNative) return Promise.resolve(false);
  ready ??= (async () => {
    try {
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== "granted") return false;
      await LocalNotifications.registerActionTypes({
        types: [
          { id: GYM_TYPE, actions: [{ id: "clock-in", title: t("Start workout"), foreground: false }] },
          {
            id: WORKOUT_TYPE,
            actions: [
              { id: "set-done", title: t("Set done"), foreground: false },
              { id: "clock-out", title: t("Finish"), foreground: false, destructive: true },
            ],
          },
        ],
      });
      if (platform === "android") {
        await LocalNotifications.createChannel({ id: "reminders", name: t("Reminders"), importance: 4, vibration: true });
        await LocalNotifications.createChannel({ id: "workout", name: t("Workout"), importance: 3, vibration: false });
      }
      return true;
    } catch {
      return false;
    }
  })();
  return ready;
}

const hm = (hhmm: string, shift = 0) => {
  const m = (minutesOf(hhmm) + shift + 1440) % 1440;
  return { hour: Math.floor(m / 60), minute: m % 60 };
};
// Capacitor weekdays run Sunday = 1 … Saturday = 7; the plan uses Monday = 0.
const capWeekday = (mon0: number) => ((mon0 + 1) % 7) + 1;

function reminderSchedule(s: AppState): LocalNotificationSchema[] {
  const r = s.reminders;
  const p = s.profile;
  const list: LocalNotificationSchema[] = [];
  const daily = (id: number, title: string, body: string, time: { hour: number; minute: number }, extra?: Partial<LocalNotificationSchema>) =>
    list.push({ id, title, body, channelId: "reminders", schedule: { on: time, repeats: true, allowWhileIdle: true }, ...extra });

  const c = cycleOf(p);
  const cycleNow = c.on ? cycleStatus(c, s.periods ?? [], todayKey()) : null;
  // A period day in Ramadan: no fast, so no sahur or iftar reminders until it ends.
  const haid = haidToday(p, cycleNow);
  // Like the watch's activity nudges: a short headline (shown bold) and a line that uses the
  // person's first name when they gave one.
  const name = (p.name ?? "").trim().split(/\s+/)[0];
  const say = (withName: string, plain: string, vars: Record<string, string | number> = {}) => (name ? t(withName, { ...vars, name }) : t(plain, vars));
  if (r.meals && !(p.fasting === "ramadan" && haid)) {
    if (p.fasting === "ramadan") {
      daily(ID.meal, t("Sahur ends at {time}", { time: p.fastTimes.sahur }), say("Slow carbs, protein and water will carry you through the fast, {name}.", "Slow carbs, protein and water will carry you through the fast."), hm(p.fastTimes.sahur, -45));
      daily(ID.meal + 1, t("Time to break your fast"), say("Water and dates first, {name}, then log your meal.", "Water and dates first, then log your meal."), hm(p.fastTimes.iftar));
    } else {
      daily(ID.meal, say("Good morning, {name}", "Good morning"), t("Start the day right: log your breakfast."), hm(r.breakfast));
      daily(ID.meal + 1, t("Lunch time"), say("What's on your plate, {name}? Log it in seconds.", "What's on your plate? Log it in seconds."), hm(r.lunch));
      daily(ID.meal + 2, t("Dinner time"), t("Log your dinner and see how your day adds up."), hm(r.dinner));
    }
  }
  if (r.water) {
    // Every two hours while awake; during Ramadan only between iftar and sahur.
    const hours = p.fasting === "ramadan" ? [20, 21, 22, 23] : [9, 11, 13, 15, 17, 19, 21];
    const lines = [
      say("A glass now keeps you on track, {name}.", "A glass now keeps you on track."),
      t("Your body runs better hydrated. Have a glass."),
      t("Quick break: a glass of water, then back to it."),
    ];
    hours.forEach((h, i) => daily(ID.water + i, t("Time for water"), lines[i % lines.length], { hour: h, minute: 0 }));
  }
  if (r.gym) {
    const plan = planFor(s);
    for (const d of plan.days) {
      list.push({
        id: ID.gym + d.weekday,
        title: t("It's {title} day", { title: t(d.title) }),
        body: say("Ready, {name}? Tap Start workout to start the timer.", "Ready? Tap Start workout to start the timer."),
        channelId: "reminders",
        actionTypeId: GYM_TYPE,
        extra: { kind: "gym" },
        schedule: { on: { weekday: capWeekday(d.weekday), ...hm(r.gymTime) }, repeats: true, allowWhileIdle: true },
      });
    }
  }
  // Tonight's nudge, worked out from what's logged so far today: what's left of the workout, the
  // protein or the water. It's rescheduled whenever something is logged, so it's never stale.
  const nudge = eveningNudge(s, say);
  if (nudge) list.push({ id: ID.nudge, ...nudge, channelId: "reminders", schedule: { at: nudge.at, allowWhileIdle: true } });
  // Supplements and medicines: one daily reminder per dose time (up to 20).
  s.supplements
    .filter((x) => x.remind)
    .flatMap((x) => x.times.map((time) => ({ x, time })))
    .slice(0, 20)
    .forEach(({ x, time }, i) => daily(ID.supplement + i, t("Time for {name}", { name: x.name }), x.dose ? t("{dose} · tick it off in Forge", { dose: x.dose }) : t("Tick it off in Forge when you've taken it."), hm(time)));
  const cycle = c.remind ? cycleNow : null;
  if (cycle) {
    // 9 am two days before, and on the day it's expected.
    const at = (daysBefore: number) => {
      const [y, m, d] = cycle.nextStart.split("-").map(Number);
      return new Date(y, m - 1, d - daysBefore, 9, 0);
    };
    const soon = at(2);
    if (soon.getTime() > Date.now())
      list.push({ id: ID.period, title: t("Period expected in 2 days"), body: t("Pack what you need. Lighter training is fine if you feel tired."), channelId: "reminders", schedule: { at: soon, allowWhileIdle: true } });
    const due = at(0);
    if (due.getTime() > Date.now())
      list.push({ id: ID.period + 1, title: t("Period due today"), body: t("If it started, log it in Forge so predictions stay accurate."), channelId: "reminders", schedule: { at: due, allowWhileIdle: true } });
  }
  // The pill: daily on active days. Scheduled day by day for the next two weeks, so the break or
  // placebo week stays quiet.
  const pill = p.sex === "female" ? p.cycle.pill : undefined;
  if (pill?.on && pill.remind) {
    const { hour, minute } = hm(pill.time);
    for (let i = 0; i < 14; i++) {
      const at = new Date();
      at.setDate(at.getDate() + i);
      at.setHours(hour, minute, 0, 0);
      const day = pillDay(pill, todayKey(at));
      if (at.getTime() > Date.now() && day?.active)
        list.push({ id: ID.pill + i, title: t("Time for your pill"), body: t("Day {n} of {total} · tick it off in Forge", { n: day.day, total: day.pack }), channelId: "reminders", schedule: { at, allowWhileIdle: true } });
    }
  }
  // Fasts to replace: the evening before Mondays and Thursdays, outside Ramadan.
  if (p.fasting !== "ramadan" && qadaOwed(s.days, p.cycle.qadaAdjust) > 0) {
    // Sunday and Wednesday evenings (the plan's weekdays run Monday = 0).
    [6, 2].forEach((weekday, i) =>
      list.push({
        id: ID.qada + i,
        title: t("Replace a fast tomorrow?"),
        body: t("{n} fasts to replace. Set your intention tonight and have sahur.", { n: qadaOwed(s.days, p.cycle.qadaAdjust) }),
        channelId: "reminders",
        schedule: { on: { weekday: capWeekday(weekday), hour: 21, minute: 0 }, repeats: true, allowWhileIdle: true },
      }),
    );
  }
  return list;
}

/** "You can still do it": one evening notification about the goal that's closest to done. */
export function eveningNudge(
  s: AppState,
  say: (withName: string, plain: string, vars?: Record<string, string | number>) => string,
  now = new Date(),
): { title: string; body: string; at: Date } | null {
  const r = s.reminders;
  const p = s.profile;
  if (p.fasting === "ramadan" || !(r.meals || r.water || r.gym)) return null;
  // An hour and a half after dinner, and no later than 9:30 pm.
  const at = new Date(now);
  const { hour, minute } = hm(r.dinner, 90);
  at.setHours(hour, minute, 0, 0);
  if (at.getHours() * 60 + at.getMinutes() > 21 * 60 + 30) at.setHours(21, 30, 0, 0);
  if (at.getTime() <= now.getTime()) return null;
  const today = todayKey(now);
  if (r.gym && !s.sessions.some((x) => x.date === today)) {
    const day = planFor(s).days.find((d) => d.weekday === weekdayOf(today));
    if (day)
      return { at, title: t("There's still time"), body: say("Today's {title} is waiting. Even 20 minutes counts, {name}.", "Today's {title} is waiting. Even 20 minutes counts.", { title: t(day.title) }) };
  }
  const entries = s.log.filter((e) => e.date === today);
  if (r.meals && entries.length) {
    const left = Math.round(targets(p).protein - sum(entries.map((e) => e.nutrients)).protein);
    if (left >= 10) return { at, title: t("You can still do it"), body: say("{g} g of protein and you'll hit today's goal, {name}.", "{g} g of protein and you'll hit today's goal.", { g: left }) };
  }
  if (r.water) {
    const glass = p.waterServingMl ?? GLASS_ML;
    const ml = s.days.find((d) => d.id === today)?.waterMl ?? 0;
    const glasses = Math.ceil((waterGoalMl(p) - ml) / glass);
    if (glasses > 0 && glasses <= 4)
      return { at, title: t("You can still do it"), body: say("{n} more glasses of water and you'll hit today's goal, {name}.", "{n} more glasses of water and you'll hit today's goal.", { n: glasses }) };
  }
  if (r.meals && !entries.length) return { at, title: t("How did today go?"), body: say("Log today's meals so your numbers add up, {name}.", "Log today's meals so your numbers add up.") };
  return null;
}

const allReminderIds = () =>
  [...Array(3).keys()]
    .map((i) => ID.meal + i)
    .concat([ID.nudge], [...Array(7).keys()].map((i) => ID.water + i), [...Array(7).keys()].map((i) => ID.gym + i), [ID.period, ID.period + 1], [...Array(20).keys()].map((i) => ID.supplement + i), [...Array(14).keys()].map((i) => ID.pill + i), [ID.qada, ID.qada + 1]);

/** Replace scheduled reminders with what the current settings call for. */
export async function syncReminders(s: AppState = getState()) {
  if (!isNative) return;
  const wanted = reminderSchedule(s);
  const any = s.reminders.meals || s.reminders.water || s.reminders.gym || (cycleOf(s.profile).on && s.profile.cycle.remind) || s.supplements.some((x) => x.remind) || !!s.profile.cycle.pill?.remind || qadaOwed(s.days, s.profile.cycle.qadaAdjust) > 0;
  if (any && !(await notificationsReady())) return;
  try {
    await LocalNotifications.cancel({ notifications: allReminderIds().map((id) => ({ id })) });
    if (wanted.length) await LocalNotifications.schedule({ notifications: wanted });
  } catch {
    /* ignore — reminders are best effort */
  }
}

/** Show (or clear) the ongoing "clocked in" notification with a Clock out button. */
async function syncWorkoutNotification(s: AppState) {
  if (!isNative) return;
  const active = s.sessions.find((x) => x.id === s.activeSessionId && !x.endedAt);
  try {
    if (!active) {
      await LocalNotifications.cancel({ notifications: [{ id: ID.workout }, { id: ID.rest }, { id: ID.restStart }] });
      return;
    }
    if (!(await notificationsReady())) return;
    const at = new Date(active.startedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: ID.workout,
          title: t("{title} · in progress", { title: active.title }),
          body: t("Started at {time}. Tap Set done after each set, Finish at the end.", { time: at }),
          channelId: "workout",
          ongoing: true,
          autoCancel: false,
          actionTypeId: WORKOUT_TYPE,
          extra: { kind: "workout", sessionId: active.id },
        },
      ],
    });
  } catch {
    /* ignore */
  }
}

/** "Rest 1:30" and "Next set at 10:32 AM.", for the notification shown when a set is done, with what the next set is. */
export function restMessage(endsAt: number, now = Date.now(), next?: string) {
  const secs = Math.max(0, Math.round((endsAt - now) / 1000));
  const length = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  const clock = new Date(endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const when = t("Next set at {clock}. Your phone will buzz when it's time.", { clock });
  return { title: t("Rest {time}", { time: length }), body: next ? `${when}\n${next}` : when };
}

/** What the next set of the running workout is, for the notifications. */
const upNext = (s: AppState = getState()) => {
  const active = s.sessions.find((x) => x.id === s.activeSessionId && !x.endedAt);
  return active ? nextSetText(nextSet(active)) : undefined;
};

/** Tell the person when their next set is, and buzz when rest is over, even with the screen off. */
export async function scheduleRestEnd(endsAt: number | null) {
  if (!isNative) return;
  setLiveRest(endsAt);
  try {
    await LocalNotifications.cancel({ notifications: [{ id: ID.rest }, { id: ID.restStart }] });
    if (endsAt && (await notificationsReady())) {
      const next = upNext();
      const { title, body } = restMessage(endsAt, Date.now(), next);
      // Both carry the Set done button, so the next set can be ticked from the lock screen or a watch.
      const buttons = { actionTypeId: WORKOUT_TYPE, extra: { kind: "workout" } };
      await LocalNotifications.schedule({
        notifications: [
          // Now: how long to rest, when the next set is and what it is.
          { id: ID.restStart, title, body, channelId: "workout", ...buttons },
          // When it's time: buzz.
          { id: ID.rest, title: t("Rest over"), body: next ?? t("Time for your next set."), channelId: "reminders", schedule: { at: new Date(endsAt), allowWhileIdle: true }, ...buttons },
        ],
      });
    }
  } catch {
    /* ignore */
  }
}

/** Clock in from a reminder: start today's planned session, or a free workout. */
export function clockInFromReminder() {
  const s = getState();
  if (s.activeSessionId) return;
  const plan = planFor(s);
  const day = plan.days.find((d) => d.weekday === weekdayOf(todayKey()));
  actions.clockIn(day ? day.title : "Workout", day ? withStartWeights(sessionFromPlan(day), s.sessions, s.profile, day.kgFactor) : []);
}

export function clockOutFromNotification() {
  const s = getState();
  const active = s.sessions.find((x) => x.id === s.activeSessionId);
  if (active) actions.clockOut(active.id, sessionKcal(active, s.profile.weightKg, Date.now()));
}

/** "Set done" on a notification or watch: tick the next set and start the rest. */
export function setDoneFromNotification(now = Date.now()) {
  const s = getState();
  const active = s.sessions.find((x) => x.id === s.activeSessionId && !x.endedAt);
  const r = active && markNextDone(active);
  if (!active || !r) return null;
  actions.updateSession(active.id, () => r.session);
  const rest = r.restSec ? { endsAt: now + r.restSec * 1000, total: r.restSec } : null;
  setRestTimer(rest);
  if (rest) void scheduleRestEnd(rest.endsAt);
  else {
    // No rest (a superset or a warm-up set): straight on, with the button for the next one.
    setLiveRest(null);
    LocalNotifications.schedule({
      notifications: [{ id: ID.restStart, title: t("Next set"), body: upNext() ?? "", channelId: "workout", actionTypeId: WORKOUT_TYPE, extra: { kind: "workout" } }],
    }).catch(() => {});
  }
  return r;
}

/** Wire notification buttons and keep notifications in step with the app's data. */
export function startNativeServices() {
  if (!isNative) return;
  // The "Today's plan" widget's Start button opens forge://start-plan.
  const fromWidget = (url?: string) => url?.startsWith("forge://start-plan") && clockInFromReminder();
  void CapApp.getLaunchUrl().then((r) => fromWidget(r?.url)).catch(() => {});
  void CapApp.addListener("appUrlOpen", (e) => fromWidget(e.url));
  LocalNotifications.addListener("localNotificationActionPerformed", (e) => {
    if (e.actionId === "clock-in") clockInFromReminder();
    if (e.actionId === "clock-out") clockOutFromNotification();
    if (e.actionId === "set-done") setDoneFromNotification();
  }).catch(() => {});

  startWidgetSync();
  let prev = getState();
  syncWorkoutNotification(prev);
  syncLiveActivity(prev);
  // Day-by-day reminders (the pill, sahur and iftar around a period) look ahead from today: refresh
  // them each time the app opens.
  syncReminders(prev);
  document.addEventListener("visibilitychange", () => !document.hidden && syncReminders());
  subscribe(() => {
    const s = getState();
    // The "clocked in" notification is posted once per workout: re-posting it after every set
    // made it pop up again each time a set was ticked.
    if (s.activeSessionId !== prev.activeSessionId) syncWorkoutNotification(s);
    if (s.activeSessionId !== prev.activeSessionId || s.sessions !== prev.sessions) syncLiveActivity(s);
    if (s.reminders !== prev.reminders || s.profile !== prev.profile || s.split !== prev.split || s.language !== prev.language || s.periods !== prev.periods || s.supplements !== prev.supplements || qadaOwed(s.days) !== qadaOwed(prev.days)) syncReminders(s);
    // Logging food, water or a workout changes tonight's nudge: update it once things settle.
    else if (s.log !== prev.log || s.days !== prev.days || s.sessions !== prev.sessions) {
      clearTimeout(nudgeTimer);
      nudgeTimer = setTimeout(() => syncReminders(), 3000);
    }
    prev = s;
  });
}

// ── Files & sharing ──────────────────────────────────────

/** Save a file and open the share sheet (phone) or download it (browser). */
export async function shareFile(name: string, data: Blob, title: string) {
  if (isNative) {
    const base64 = await blobToBase64(data);
    const { uri } = await Filesystem.writeFile({ path: name, data: base64, directory: Directory.Cache });
    await Share.share({ title, files: [uri], dialogTitle: title });
    return;
  }
  const file = new File([data], name, { type: data.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function blobToBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(b);
  });
}

/** Share a message (WhatsApp, Telegram…); on a computer without sharing, copy it. Returns how. */
export async function shareText(text: string, title: string): Promise<"shared" | "copied" | "cancelled"> {
  try {
    if (isNative) {
      await Share.share({ title, text, dialogTitle: title });
      return "shared";
    }
    if (navigator.share) {
      await navigator.share({ title, text });
      return "shared";
    }
  } catch (e) {
    if ((e as Error).name === "AbortError" || /cancel/i.test((e as Error).message)) return "cancelled";
  }
  await navigator.clipboard?.writeText(text).catch(() => {});
  return "copied";
}

import { t } from "../i18n";
import { cycleOf, cycleStatus } from "./cycle";
import { cycleKcal } from "./cycleCare";
import { planFor, sessionKcal } from "./fitness";
import { sum, targets } from "./nutrition";
import { platform } from "./platform";
import { WNative as StepsNative, stepKcal } from "./steps";
import { getState, subscribe, todayKey, weekdayOf, type AppState } from "./store";

// Keeps the Android home-screen widget showing today's numbers: calories left (worked out the
// same way as on Today), eaten, burned and protein. Sent a moment after anything changes.

interface WidgetPlugin {
  updateWidget(o: Record<string, string | number>): Promise<void>;
  updatePlanWidget(o: Record<string, string | number | boolean>): Promise<void>;
}
// One plugin object for the app's own native code (registering it twice only warns).
const WNative = StepsNative as unknown as WidgetPlugin;

export function widgetNumbers(s: AppState, today = todayKey(), now = Date.now()) {
  const { profile } = s;
  const base = targets(profile);
  const target = base.kcal + cycleKcal(cycleOf(profile).on ? profile.cycle : {}, cycleStatus(cycleOf(profile), s.periods, today));
  const eaten = sum(s.log.filter((e) => e.date === today).map((e) => e.nutrients));
  const steps = s.days.find((d) => d.id === today)?.steps ?? 0;
  const walk = profile.stepsOn && profile.stepsInBudget ? stepKcal(steps, profile.weightKg) : 0;
  const burned = s.sessions.filter((x) => x.date === today).reduce((a, x) => a + (x.endedAt ? x.kcal : sessionKcal(x, profile.weightKg, now)), 0) + walk;
  return {
    date: today,
    target: Math.round(target),
    eaten: Math.round(eaten.kcal),
    burned: Math.round(burned),
    left: Math.round(target - eaten.kcal + burned),
    protein: Math.round(eaten.protein),
    proteinTarget: Math.round(base.protein),
  };
}

/** Today's plan for the "Today's plan" widget: title, a line under it, and the first exercises. */
export function planWidgetData(s: AppState, today = todayKey()) {
  const day = planFor(s).days.find((d) => d.weekday === weekdayOf(today));
  const done = s.sessions.some((x) => x.date === today && x.endedAt);
  if (!day)
    return { date: today, rest: true, done, title: t("Rest day"), sub: t("A walk or stretch helps recovery"), items: "" };
  const names = day.exercises.map((e) => e.name);
  return {
    date: today,
    rest: false,
    done,
    title: t(day.title),
    sub: done ? t("Done today. Nice work!") : t("{n} exercises · about {min} min", { n: names.length, min: day.estMinutes }),
    items: names.slice(0, 4).map((n) => `• ${n}`).join("\n") + (names.length > 4 ? `\n${t("+{n} more", { n: names.length - 4 })}` : ""),
  };
}

let timer: ReturnType<typeof setTimeout> | undefined;
let lastPlan = "";
let last = "";
function send() {
  const s = getState();
  const data = {
    ...widgetNumbers(s),
    labelLeft: t("kcal left"),
    labelOver: t("kcal over"),
    labelEaten: t("Eaten"),
    labelBurned: t("Burned"),
    labelProtein: t("Protein"),
  };
  const key = JSON.stringify(data);
  if (key !== last) {
    last = key;
    WNative.updateWidget(data).catch(() => {});
  }
  const plan = { ...planWidgetData(s), kicker: t("TODAY'S PLAN"), labelStart: t("Start"), labelDone: t("Done"), labelOpen: t("Open Forge for today's plan") };
  const planKey = JSON.stringify(plan);
  if (planKey !== lastPlan) {
    lastPlan = planKey;
    WNative.updatePlanWidget?.(plan)?.catch(() => {});
  }
}

/** Start keeping the widget up to date (Android only). */
export function startWidgetSync() {
  if (platform !== "android") return;
  send();
  subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(send, 1500);
  });
  document.addEventListener("visibilitychange", () => document.hidden && send());
}

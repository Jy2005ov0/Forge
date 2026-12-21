import { RecapBanner } from "../components/Recap";
import { TabTip } from "../components/TabTip";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useMotionValue, useTransform } from "motion/react";
import {
  Barcode,
  CalendarDays,
  CalendarHeart,
  ChevronRight,
  Dumbbell,
  Flame,
  LineChart,
  Mic,
  MoonStar,
  Plus,
  Scale,
  Search,
  Trash2,
  Utensils,
  History,
  SlidersHorizontal,
} from "lucide-react";
import { locale, t, useLanguage } from "../i18n";
import { exName, useExerciseNames } from "../i18n/exercises";
import { mealLabel, mealOptions } from "../lib/api";
import { mealShare } from "../lib/ideas";
import { firstName } from "../lib/names";
import {
  formatDuration,
  sessionKcal,
  sessionMinutes,
} from "../lib/fitness";
import { bmi, round, sum, targets } from "../lib/nutrition";
import {
  cycleOf,
  cycleStatus,
  lateAdvice,
  periodDue,
  periodLength,
  phaseName,
  phaseTip,
} from "../lib/cycle";
import { fastStatus, logStreak } from "../lib/progress";
import { bmiBand, bmiWords } from "../lib/recommend";
import { actions, todayKey, useStore, useTodayKey } from "../lib/store";
import type { LogEntry, MealType } from "../lib/types";
import {
  Bar,
  MacroBars,
  SPRING,
  Sheet,
  haptic,
  showToast,
  useNow,
} from "../components/ui";
import { WaterTile } from "../components/ProgressSheet";
import { LogEntrySheet, deleteLogEntry } from "../components/LogEntrySheet";
import { CycleCalendar } from "../components/CycleCalendar";
import { CycleHistorySheet, LockedCycle, PeriodFoodIdea, PillCard, QadaCard, SymptomSheet, SymptomSummary } from "../components/CycleCare";
import { cravingSwaps, cycleKcal, haidToday, inFertileWindow } from "../lib/cycleCare";
import { useCycleOpen } from "../lib/cycleLock";
import { LateAdviceSheetBody } from "../components/LateAdviceSheet";
import { PeopleSheet, householdSize } from "../components/People";
import { QuickAddSheet, VoiceLogSheet } from "../components/QuickLog";
import { CheckInCard, StepsTile, SupplementsCard } from "../components/Daily";
import { DailyTargetButton } from "../components/CalorieTarget";
import { AvatarSwitch } from "../components/AvatarSwitch";
import { WeeklyReportSheet } from "../components/WeeklyReport";
import { MealIdeasCard } from "../components/MealIdeas";
import { TODAY_BLOCKS, TodayLayoutSheet, todayOrder, type TodayBlock } from "../components/TodayLayout";
import { stepKcal, useStepUpdates } from "../lib/steps";
import { addDays } from "../lib/progress";
import type { SheetKind, Tab } from "../App";
import { FoodIcon, MealIcon } from "../components/FoodIcon";

const hm = (min: number) =>
  min >= 60
    ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`
    : `${min}m`;

/** Where the person is in their Ramadan or 16:8 fast. */
function FastCard({ now }: { now: number }) {
  const profile = useStore((s) => s.profile);
  const periods = useStore((s) => s.periods);
  const f = fastStatus(profile, new Date(now));
  // A period day in Ramadan isn't a fasting day (the Fasts to replace card says so).
  if (!f || haidToday(profile, cycleStatus(cycleOf(profile), periods, todayKey(new Date(now))))) return null;
  const ramadan = profile.fasting === "ramadan";
  const title = f.eating
    ? ramadan
      ? t("Sahur ends in {time}", { time: hm(f.minutesLeft) })
      : t("Eating window closes in {time}", { time: hm(f.minutesLeft) })
    : ramadan
      ? t("Iftar in {time}", { time: hm(f.minutesLeft) })
      : t("Fasting · window opens in {time}", { time: hm(f.minutesLeft) });
  const sub = ramadan
    ? t("Sahur until {sahur} · Iftar at {iftar}", {
        sahur: f.closes,
        iftar: f.opens,
      })
    : t("Eat between {from} and {to}", { from: f.opens, to: f.closes });
  return (
    <div
      className="card"
      style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12 }}
      data-testid="fast-card"
    >
      <div
        className="icon-tile"
        style={{ background: f.eating ? "var(--green)" : "var(--indigo)" }}
      >
        <MoonStar size={18} />
      </div>
      <div className="row-main">
        <div className="tile-title">{title}</div>
        <div className="tile-sub">{sub}</div>
      </div>
    </div>
  );
}

const longDate = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale(), {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

/** The whole cycle at a glance: period days, the fertile window (if shown) and today. */
function CycleDots({ day, length, periodDays, fertile }: { day: number; length: number; periodDays: number; fertile: boolean }) {
  const n = Math.min(45, Math.max(20, length));
  const ovulation = length - 14;
  return (
    <div className="cycle-dots" aria-hidden>
      {Array.from({ length: n }, (_, k) => {
        const d = k + 1;
        const cls =
          d === day ? "now" : d <= periodDays ? "p" : fertile && d >= ovulation - 5 && d <= ovulation + 1 ? "f" : undefined;
        return <i key={d} className={cls} />;
      })}
    </div>
  );
}

/** Cycle day, phase and what it means for training and food; a one-tap "Period started" when it's due. */
function CycleCard({ today }: { today: string }) {
  const profile = useStore((s) => s.profile);
  const periods = useStore((s) => s.periods);
  const log = useStore((s) => s.log);
  const weights = useStore((s) => s.weights);
  const sessions = useStore((s) => s.sessions);
  const [calendar, setCalendar] = useState(false);
  const [adviceOpen, setAdviceOpen] = useState(false);
  const [symptomsOpen, setSymptomsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [swaps, setSwaps] = useState(false);
  const unlocked = useCycleOpen();
  const cycle = cycleOf(profile);
  if (!cycle.on) return null;
  if (!unlocked) return <LockedCycle />;
  const calendarButton = (
    <button
      className="btn small secondary"
      style={{ marginTop: 10 }}
      onClick={() => setCalendar(true)}
      data-testid="period-calendar-btn"
    >
      <CalendarDays size={16} /> {t("Period calendar")}
    </button>
  );
  // Always the same element in the same place, so marking a day (which changes the card) doesn't reset it.
  const c = cycleStatus(cycle, periods, today);
  const advice = lateAdvice(c, {
    periods,
    weights,
    log,
    sessions,
    profile,
    kcalTarget: targets(profile).kcal,
    today,
  });
  const logStart = () => {
    actions.logPeriod(today);
    setAdviceOpen(false);
    showToast(t("Period logged · day 1"));
  };
  const sheet = (
    <>
      <CycleCalendar open={calendar} onClose={() => setCalendar(false)} />
      <SymptomSheet open={symptomsOpen} onClose={() => setSymptomsOpen(false)} date={today} />
      <CycleHistorySheet open={historyOpen} onClose={() => setHistoryOpen(false)} />
      <Sheet
        open={adviceOpen && !!advice}
        onClose={() => setAdviceOpen(false)}
        title={t("Period late")}
      >
        {advice && (
          <LateAdviceSheetBody advice={advice} onStarted={logStart} />
        )}
      </Sheet>
    </>
  );
  if (!c) {
    return (
      <>
        {sheet}
        <div
          className="card cycle-card"
          style={{ marginTop: 12 }}
          data-testid="cycle-card"
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="icon-tile" style={{ background: "var(--pink)" }}>
              <CalendarHeart size={18} />
            </div>
            <div className="row-main">
              <div className="tile-title">{t("Cycle tracking is on")}</div>
              <div className="tile-sub">
                {t("Mark your last period on the calendar to see predictions.")}
              </div>
            </div>
          </div>
          <div className="btn-row">
            {calendarButton}
            <button
              className="btn small secondary"
              style={{ marginTop: 10 }}
              onClick={logStart}
            >
              {t("Started today")}
            </button>
          </div>
        </div>
      </>
    );
  }
  const extraKcal = cycleKcal(cycle, c);
  const fertileNow = !!cycle.fertile && inFertileWindow(c);
  const title =
    c.phase === "period"
      ? t("Period · day {n}", { n: c.day })
      : c.phase === "late"
        ? t("Period late · day {n}", { n: c.day })
        : t("Day {n} · {phase}", { n: c.day, phase: phaseName(c.phase) });
  const next =
    c.daysUntil > 1
      ? t("Next period in {n} days · {date}", {
          n: c.daysUntil,
          date: longDate(c.nextStart),
        })
      : c.daysUntil === 1
        ? t("Next period expected tomorrow")
        : c.daysUntil === 0
          ? t("Next period expected today")
          : t("Expected {date}", { date: longDate(c.nextStart) });
  return (
    <>
      {sheet}
      <div
        className="card cycle-card"
        style={{ marginTop: 12 }}
        data-testid="cycle-card"
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="icon-tile" style={{ background: "var(--pink)" }}>
            <CalendarHeart size={18} />
          </div>
          <div className="row-main">
            <div className="tile-title">{title}</div>
            <div className="tile-sub">{next}</div>
            <CycleDots day={c.day} length={c.length} periodDays={periodLength(periods, cycle.periodDays)} fertile={!!cycle.fertile} />
            {fertileNow && (
              <div className="tile-sub fertile-note" data-testid="fertile-now">
                {t("Fertile window (estimate, not birth control)")}
              </div>
            )}
          </div>
        </div>
        <p className="tile-sub" style={{ margin: "10px 0 0" }}>
          {phaseTip(c)}
        </p>
        {extraKcal > 0 && (
          <p className="tile-sub cycle-extra" data-testid="luteal-kcal">
            {t("+{n} kcal added to today's target for the days before your period.", { n: extraKcal })}
          </p>
        )}
        {(c.phase === "luteal" || c.phase === "period") && (
          <>
            <button className="link tap cycle-swaps-toggle" aria-expanded={swaps} onClick={() => setSwaps((v) => !v)}>
              {swaps ? t("Hide craving swaps") : t("Craving something? Smart swaps")}
            </button>
            {swaps && (
              <ul className="cycle-swaps" data-testid="craving-swaps">
                {cravingSwaps().map((x) => (
                  <li key={x.craving}>
                    <strong>{x.craving}</strong> → {x.swap}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <SymptomSummary date={today} onOpen={() => setSymptomsOpen(true)} />
        <PeriodFoodIdea date={today} />
        <div className="btn-row">
          {advice && (
            <button
              className="btn small"
              style={{ marginTop: 10 }}
              onClick={() => setAdviceOpen(true)}
            >
              {t("What to do")}
            </button>
          )}
          {calendarButton}
          <button className="btn small secondary" style={{ marginTop: 10 }} onClick={() => setHistoryOpen(true)}>
            <History size={16} /> {t("History")}
          </button>
          {periodDue(c) && (
            <button
              className="btn small secondary"
              style={{ marginTop: 10 }}
              onClick={logStart}
            >
              {t("Started today")}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * A food in today's log. Tap it to change the amount or meal, swipe it left (or tap the bin) to delete.
 * Deleting always offers Undo.
 */
function LogRow({ e, onEdit }: { e: LogEntry; onEdit: () => void }) {
  const x = useMotionValue(0);
  const reveal = useTransform(x, [-96, -24, 0], [1, 0.4, 0]);
  // A swipe that starts on a button must not also count as tapping it (that deleted twice).
  const swiped = useRef(false);
  return (
    <div className="swipe-row">
      <motion.div className="swipe-delete" style={{ opacity: reveal }} aria-hidden>
        <Trash2 size={18} /> {t("Delete")}
      </motion.div>
      <motion.div
        className="row"
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: -110, right: 0 }}
        dragElastic={{ left: 0.25, right: 0 }}
        dragSnapToOrigin
        style={{ x, touchAction: "pan-y" }}
        onPointerDownCapture={() => (swiped.current = false)}
        onDragStart={() => (swiped.current = true)}
        onDragEnd={(_, info) => {
          if (info.offset.x < -90 || info.velocity.x < -700) deleteLogEntry(e);
        }}
        onClickCapture={(ev) => {
          if (!swiped.current) return;
          ev.preventDefault();
          ev.stopPropagation();
        }}
      >
        <FoodIcon name={e.name} size={36} />
        <button className="row-main log-edit" onClick={onEdit} aria-label={t("Edit {name}", { name: e.name })}>
          <div className="row-title">{e.name}</div>
          <div className="row-sub">
            {e.note ? `${e.note} · ` : ""}
            {round(e.grams)} g · {t("{p} g protein", { p: round(e.nutrients.protein) })}
          </div>
        </button>
        <span className="row-value">{round(e.nutrients.kcal)}</span>
        <button className="icon-btn log-remove" aria-label={t("Remove {name}", { name: e.name })} onClick={() => deleteLogEntry(e)}>
          <Trash2 size={15} />
        </button>
      </motion.div>
    </div>
  );
}

/** A 270° gauge: the day's calories, open at the bottom. */
function Gauge({ progress, children }: { progress: number; children: ReactNode }) {
  const p = Math.max(0, Math.min(1, progress));
  const arc = "M 29.5 129.5 A 70 70 0 1 1 128.5 129.5";
  return (
    <div className="gauge">
      <svg viewBox="0 0 158 150" aria-hidden>
        <path d={arc} stroke="var(--bg-fill)" strokeWidth={13} fill="none" strokeLinecap="round" />
        <motion.path
          d={arc}
          stroke={progress > 1 ? "var(--red)" : "var(--ring, var(--ember))"}
          strokeWidth={13}
          fill="none"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: p, opacity: p > 0 ? 1 : 0 }}
          transition={{ type: "spring", bounce: 0, duration: 0.9 }}
        />
      </svg>
      <div className="gauge-center">{children}</div>
    </div>
  );
}

/** A small ring around a meal's icon: how much of its share of the day it has used. */
function MealRing({ progress }: { progress: number }) {
  if (progress <= 0) return null;
  const over = progress > 1.05;
  return (
    <svg className="meal-ring" viewBox="0 0 50 50" aria-hidden>
      <circle
        cx={25}
        cy={25}
        r={23}
        fill="none"
        stroke={over ? "var(--red)" : "var(--ring, var(--ember))"}
        strokeWidth={2.5}
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${Math.min(100, progress * 100)} 100`}
        transform="rotate(-90 25 25)"
      />
    </svg>
  );
}

/** Weight over the last 30 days as a tiny line. */
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values
    .map((v, i) => `${round((i / (values.length - 1)) * 140, 1)},${round(3 + (1 - (v - lo) / span) * 20, 1)}`)
    .join(" ");
  return (
    <svg className="spark" viewBox="0 0 140 26" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} fill="none" stroke="var(--orange)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Today's tiles that sit side by side under "Your day". */
const TILE_BLOCKS: TodayBlock[] = ["water", "workouts", "body"];

export function Today({
  go,
  openSheet,
}: {
  go: (t: Tab) => void;
  openSheet: (k: SheetKind) => void;
}) {
  useLanguage();
  useExerciseNames();
  const layout = useStore((s) => s.todayLayout);
  const [customise, setCustomise] = useState(false);
  const offCount = (layout?.hidden ?? []).filter((id) => TODAY_BLOCKS.some((b) => b.id === id && !b.fixed)).length;
  const profile = useStore((s) => s.profile);
  const log = useStore((s) => s.log);
  const sessions = useStore((s) => s.sessions);
  const weights = useStore((s) => s.weights);
  const activeId = useStore((s) => s.activeSessionId);
  const now = useNow(activeId ? 1000 : 30_000);
  const today = useTodayKey();
  // Before a period, a little more if the person asked for it.
  const periods = useStore((s) => s.periods);
  const base = targets(profile);
  const tg = { ...base, kcal: base.kcal + cycleKcal(cycleOf(profile).on ? profile.cycle : {}, cycleStatus(cycleOf(profile), periods, today)) };
  const bmiValue = bmi(profile);

  const entries = useMemo(
    () => log.filter((e) => e.date === today),
    [log, today],
  );
  const eaten = useMemo(() => sum(entries.map((e) => e.nutrients)), [entries]);
  const todaysSessions = sessions.filter((s) => s.date === today);
  const active = sessions.find((s) => s.id === activeId);
  useStepUpdates(today);
  const stepsToday = useStore((s) => s.days.find((d) => d.id === today)?.steps ?? 0);
  const walkKcal = profile.stepsOn && profile.stepsInBudget ? stepKcal(stepsToday, profile.weightKg) : 0;
  const workoutKcal = todaysSessions.reduce(
    (a, s) => a + (s.endedAt ? s.kcal : sessionKcal(s, profile.weightKg, now)),
    0,
  );
  const burned = workoutKcal + walkKcal;
  const remaining = tg.kcal - eaten.kcal + burned;

  const personId = useStore((s) => s.personId);
  const household = useStore(householdSize);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const streak = useMemo(() => logStreak(log, today), [log, today]);
  // Ramadan shows sahur / iftar / moreh; lunch only if something was logged there.
  const meals: MealType[] = [
    ...mealOptions().map((m) => m.value),
    ...(["lunch"] as MealType[]).filter(
      (m) =>
        !mealOptions().some((o) => o.value === m) &&
        entries.some((e) => e.meal === m),
    ),
  ];

  const date = new Date().toLocaleDateString(locale(), {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const hour = new Date().getHours();
  const greet =
    hour < 12
      ? t("Good morning")
      : hour < 18
        ? t("Good afternoon")
        : t("Good evening");
  // First name only, so the greeting stays on one line.
  const first = firstName(profile.name);

  const [editing, setEditing] = useState<LogEntry | null>(null);
  const [quick, setQuick] = useState<"add" | "voice" | "report" | null>(null);
  const [openMeals, setOpenMeals] = useState<MealType[]>([]);
  // A meal opens when something new is logged to it, so the food just added is in view.
  const seenLog = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!seenLog.current) {
      seenLog.current = new Set(log.map((e) => e.id));
      return;
    }
    const added = log.filter((e) => !seenLog.current!.has(e.id));
    for (const e of log) seenLog.current.add(e.id);
    const meals = [...new Set(added.filter((e) => e.date === today).map((e) => e.meal))];
    if (meals.length) setOpenMeals((o) => [...o, ...meals.filter((m) => !o.includes(m))]);
  }, [log, today]);
  const toggleMeal = (m: MealType) =>
    setOpenMeals((o) => (o.includes(m) ? o.filter((x) => x !== m) : [...o, m]));
  const yesterday = addDays(today, -1);
  const copyYesterday = (m: MealType) => {
    const ids = actions.copyMeal(yesterday, today, m);
    if (!ids.length) return;
    haptic("success");
    showToast(t("Copied yesterday's {meal} · {n} foods", { meal: mealLabel(m), n: ids.length }), {
      label: t("Undo"),
      run: () => actions.removeLogs(ids),
    });
  };

  // Weight over the last 30 days, for the weight tile.
  const monthAgo = addDays(today, -30);
  const recentWeights = weights.filter((w) => w.date >= monthAgo && w.date <= today).map((w) => w.kg);
  const weightChange = recentWeights.length >= 2 ? round(recentWeights[recentWeights.length - 1] - recentWeights[0], 1) : null;
  const asianOverweight = bmiValue >= 23 && bmiValue < 25;
  const bandText = t(bmiWords(bmiValue));
  const bodyLabel = `${t("Body check · BMI {bmi}", { bmi: bmiValue.toFixed(1) })} · ${
    asianOverweight
      ? t("Just above healthy on the Asian scale (healthy is under 23) · see what to train and eat")
      : t("{band} · see what to train and eat", { band: bandText })
  }`;

  const limits = [
    { k: t("Sugar"), v: eaten.sugar, max: tg.sugarMax, unit: "g", color: "var(--purple)", goal: false },
    { k: t("Saturated fat"), v: eaten.satFat, max: tg.satFatMax, unit: "g", color: "var(--yellow)", goal: false },
    // Salt is what people know; 1 g of sodium is 2.5 g of salt.
    { k: t("Salt"), v: eaten.sodium / 400, max: round(tg.sodiumMax / 400, 1), unit: "g", color: "var(--teal)", goal: false, decimals: 1 },
    { k: t("Fibre (goal)"), v: eaten.fiber, max: tg.fiber, unit: "g", color: "var(--green)", goal: true },
  ];
  const overLimits = limits.filter((x) => !x.goal && x.v > x.max * 1.05).length;

  const tiles: Record<"water" | "workouts" | "body", ReactNode> = {
    water: <WaterTile />,
    workouts: (
      <button className="card day-tile pressable" onClick={() => go("train")} data-testid="workout-tile">
        <span className="day-tile-head" style={{ color: "var(--orange)" }}>
          <Dumbbell size={16} aria-hidden /> <span className="day-tile-name">{t("Workout")}</span>
          <ChevronRight size={16} className="chev day-tile-chev" aria-hidden />
        </span>
        {todaysSessions.length === 0 ? (
          <>
            <span className="day-tile-sub" style={{ marginTop: "auto" }}>{t("No workouts today")}</span>
            <span className="day-tile-link">{t("Clock in")}</span>
          </>
        ) : (
          <>
            <span className="day-tile-big tabular">
              {round(workoutKcal)}
              <small>kcal</small>
            </span>
            {todaysSessions.slice(-1).map((s) => (
              <span className="day-tile-sub" key={s.id}>
                {exName(s.title)} · {formatDuration(sessionMinutes(s, now))}
                {s.endedAt ? "" : ` · ${t("in progress")}`}
                {todaysSessions.length > 1 ? ` · +${todaysSessions.length - 1}` : ""}
              </span>
            ))}
          </>
        )}
      </button>
    ),
    body: (
      <button className="card day-tile pressable" data-tour="body-check" onClick={() => openSheet("bodyCheck")} aria-label={bodyLabel}>
        <span className="day-tile-head" style={{ color: "var(--orange)" }}>
          <Scale size={16} aria-hidden /> <span className="day-tile-name">{t("Weight")}</span>
          <ChevronRight size={16} className="chev day-tile-chev" aria-hidden />
        </span>
        <span className="day-tile-big tabular">
          {profile.weightKg ? round(profile.weightKg, 1).toFixed(1) : "–"}
          <small>kg</small>
        </span>
        <Sparkline values={recentWeights} />
        <span className="day-tile-sub">
          {weightChange !== null && weightChange !== 0 && (
            <>
              {t("{kg} kg in 30 days", { kg: `${weightChange > 0 ? "+" : "−"}${Math.abs(weightChange)}` })}
              <br />
            </>
          )}
          <span style={{ color: bmiBand(bmiValue).color }}>●</span> {t("BMI {bmi}", { bmi: bmiValue.toFixed(1) })} · {bandText}
        </span>
      </button>
    ),
  };

  const yourDay = (ids: TodayBlock[]) => (
    <Fragment key="your-day">
      <div className="section-header today-section">{t("Your day")}</div>
      {ids.includes("water") && tiles.water}
      <div className="day-tiles">
        {ids
          .filter((id) => id !== "water")
          .map((id) => (
            <Fragment key={id}>{tiles[id as "workouts" | "body"]}</Fragment>
          ))}
        <StepsTile today={today} />
      </div>
    </Fragment>
  );

  return (
    <div className="screen today">
      <PeopleSheet open={peopleOpen} onClose={() => setPeopleOpen(false)} />
      <LogEntrySheet entry={editing} onClose={() => setEditing(null)} />
      <QuickAddSheet open={quick === "add"} onClose={() => setQuick(null)} />
      <VoiceLogSheet open={quick === "voice"} onClose={() => setQuick(null)} />
      <WeeklyReportSheet open={quick === "report"} onClose={() => setQuick(null)} />
      <div className="today-top">
        <p className="today-date">{date}</p>
        {(household > 1 || !!profile.photo || streak > 0) && (
          <div className="title-actions">
            {streak > 0 && (
              <button
                className="streak-chip pressable"
                onClick={() => openSheet("progress")}
                aria-label={t("{n}-day logging streak", { n: streak })}
              >
                <Flame size={15} /> {streak}
              </button>
            )}
            {(household > 1 || !!profile.photo) && (
              <AvatarSwitch id={personId} name={profile.name} photo={profile.photo} onOpen={() => setPeopleOpen(true)} />
            )}
          </div>
        )}
      </div>
      <div className="title-row">
        <h1 className="large-title today-title">
          {greet}
          {first ? `, ${first}` : ""}
        </h1>
      </div>
      <TabTip tab="today" />

      {active && (
        <motion.button
          className="live-banner pressable"
          onClick={() => go("train")}
          layout
          transition={SPRING}
          style={{ marginBottom: 12 }}
        >
          <span className="pulse" />
          <div className="row-main">
            <div style={{ fontWeight: 600 }}>
              {t("{title} · clocked in", { title: exName(active.title) })}
            </div>
            <div style={{ fontSize: 14, opacity: 0.85 }} className="tabular">
              {formatDuration(sessionMinutes(active, now))} ·{" "}
              {round(sessionKcal(active, profile.weightKg, now))} kcal
            </div>
          </div>
          <ChevronRight size={18} />
        </motion.button>
      )}

      <RecapBanner />

      {/* Calories: what's left in the middle, eaten and burned either side, and the sum spelled out. */}
      <div className="card today-hero">
        {/* The guides point at the gauge and its sum, not the macros: on a small phone the whole
            card and a guide card don't both fit on screen. */}
        <div>
        {/* The guide frames just the ring and its numbers, so its card fits under them on small phones. */}
        <div className="hero-row" data-tour="summary">
          <div className="stat hero-side">
            <span className="stat-value tabular">{round(eaten.kcal)}</span>
            <span className="stat-label">
              <Utensils size={13} aria-hidden /> {t("Eaten")}
            </span>
          </div>
          <Gauge progress={eaten.kcal / Math.max(1, tg.kcal + burned)}>
            <div className="stat-value gauge-num tabular" style={{ color: remaining < 0 ? "var(--red)" : undefined }}>
              {Math.abs(round(remaining))}
            </div>
            <div className="stat-label" style={{ justifyContent: "center" }}>
              {remaining < 0 ? t("kcal over") : t("kcal left")}
            </div>
          </Gauge>
          <div className="stat hero-side">
            <span className="stat-value tabular">{round(burned)}</span>
            <span className="stat-label">
              <Flame size={13} color="var(--orange)" aria-hidden /> {t("Burned")}
            </span>
          </div>
        </div>
        <div className="hero-sum tabular">
          <DailyTargetButton kcal={tg.kcal} inline />
          <span aria-hidden> − </span>
          <span className="sr-only"> − </span>
          <b>{round(eaten.kcal)}</b> {t("eaten")} + <b>{round(burned)}</b> {t("burned")}
        </div>
        </div>
        {/* Nothing logged yet: three empty bars say nothing, and keeping them out brings "Log food" up on a small phone. */}
        {entries.length > 0 && <MacroBars n={eaten} t={tg} />}
      </div>

      {(() => {
        const blocks: Record<TodayBlock, ReactNode> = {
          water: null,
          workouts: null,
          body: null,
          checkin: <CheckInCard today={today} />,
          log: (
            /* One clear way to log: the main button, with barcode, voice and quick add beside it. */
            <div className="log-bar" data-tour="log-tiles">
              <button className="log-bar-search pressable" onClick={() => go("food")} aria-label={t("Search food")}>
                <Search size={19} aria-hidden />
                <span>{t("Log food")}</span>
              </button>
              <div className="log-bar-tools">
              <button className="log-bar-btn pressable" onClick={() => openSheet("barcode")} aria-label={t("Scan barcode")} data-tour="barcode">
                <Barcode size={19} />
              </button>
              <button className="log-bar-btn pressable" onClick={() => setQuick("voice")} aria-label={t("Say it")}>
                <Mic size={19} />
              </button>
              <button className="log-bar-btn pressable" onClick={() => setQuick("add")} aria-label={t("Quick add")}>
                <Plus size={20} />
              </button>
              </div>
            </div>
          ),
          ideas: (
            <>
              <MealIdeasCard today={today} meals={meals} burned={burned} now={now} />
              <SupplementsCard today={today} />
            </>
          ),
          limits: (
            <>
              <div className="section-header today-section">
                {t("Today's limits")}
                {overLimits > 0 && <span className="limits-over">{t("{n} over", { n: overLimits })}</span>}
              </div>
              <div className="card limits-grid">
                {limits.map((x) => {
                  const over = !x.goal && x.v > x.max * 1.05;
                  return (
                    <div key={x.k} className={`limit${over ? " over" : ""}`}>
                      <div className="limit-line">
                        <span className="limit-name">{x.k}</span>
                        <span className="limit-val tabular">
                          {x.decimals ? round(x.v, 1) : round(x.v)} / {x.max} {x.unit}
                        </span>
                      </div>
                      <Bar value={x.v} max={x.max} color={x.color} />
                    </div>
                  );
                })}
              </div>
            </>
          ),
          meals: (
            <>
              <div className="section-header today-section">{t("Meals")}</div>
              {/* One line per meal: calories against its share of the day and what's in it. Tap to see the foods. */}
              <div className="card meal-day" data-tour="meals">
                {meals.map((m) => {
                  const list = entries.filter((e) => e.meal === m);
                  const kcal = list.reduce((a, e) => a + e.nutrients.kcal, 0);
                  const budget = Math.round(tg.kcal * mealShare(profile.fasting, m));
                  const over = budget > 0 && kcal > budget * 1.05;
                  const open = list.length > 0 && openMeals.includes(m);
                  const canCopy = list.length === 0 && log.some((e) => e.date === yesterday && e.meal === m);
                  const head = (
                    <>
                      <span className="meal-ic" aria-hidden>
                        <MealIcon meal={m} ramadan={profile.fasting === "ramadan"} />
                        <MealRing progress={budget > 0 ? kcal / budget : 0} />
                      </span>
                      <span className="meal-text">
                        <span className="meal-name">
                          {mealLabel(m)}{" "}
                          <span className="meal-kcal tabular">
                            <span className={over ? "over" : undefined}>{round(kcal)}</span>
                            {budget > 0 ? ` / ${budget}` : ""} kcal
                          </span>
                        </span>
                        {list.length > 0 ? (
                          <span className="meal-foods">{list.map((e) => e.name).join(", ")}</span>
                        ) : (
                          // Nothing logged: a quiet second line (or a one-tap copy of yesterday's) under the name.
                          <span className="meal-empty">
                            {canCopy ? (
                              <button
                                className="link"
                                onClick={() => copyYesterday(m)}
                                aria-label={t("Copy yesterday's {meal}", { meal: mealLabel(m) })}
                              >
                                {t("Copy yesterday")}
                              </button>
                            ) : (
                              t("Nothing yet")
                            )}
                          </span>
                        )}
                      </span>
                    </>
                  );
                  return (
                    <section key={m} className={`meal-block${list.length ? "" : " no-food"}${open ? " open" : ""}`}>
                      <div className="meal-row">
                        {list.length > 0 ? (
                          <button
                            className="meal-head pressable"
                            onClick={() => toggleMeal(m)}
                            aria-expanded={open}
                            aria-label={t("{meal}: {n} foods, {kcal} kcal", { meal: mealLabel(m), n: list.length, kcal: round(kcal) })}
                          >
                            {head}
                            <ChevronRight size={16} className="chev meal-chev" aria-hidden />
                          </button>
                        ) : (
                          <div className="meal-head">{head}</div>
                        )}
                        <button className="meal-add" onClick={() => go("food")} aria-label={t("Add to {meal}", { meal: mealLabel(m) })}>
                          <Plus size={20} aria-hidden />
                        </button>
                      </div>
                      {open && (
                        <div className="meal-items">
                          {list.map((e) => (
                            <LogRow key={e.id} e={e} onEdit={() => setEditing(e)} />
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          ),
        };
        // Fasting, cycle and pill cards only show when they apply; they sit right after the day's tiles.
        const context = (
          <Fragment key="context">
            <FastCard now={now} />
            <CycleCard today={today} />
            <QadaCard today={today} />
            <PillCard today={today} />
          </Fragment>
        );
        const ids = todayOrder(layout);
        const tileIds = ids.filter((id) => TILE_BLOCKS.includes(id));
        const cards: ReactNode[] = [];
        let placed = false;
        for (const id of ids) {
          if (TILE_BLOCKS.includes(id)) {
            if (!placed) cards.push(yourDay(tileIds), context);
            placed = true;
          } else cards.push(<Fragment key={id}>{blocks[id]}</Fragment>);
        }
        if (!placed) cards.unshift(context, yourDay([]));
        return cards;
      })()}

      <div className="today-links">
        <button className="card progress-link pressable" onClick={() => openSheet("progress")}>
          <LineChart size={18} color="var(--green)" aria-hidden />
          <span className="link-title">{t("Progress")}</span>
          <span className="link-sub">{t("Weight, water and streaks")}</span>
        </button>
        <button className="card progress-link pressable" onClick={() => setQuick("report")}>
          <CalendarDays size={18} color="var(--blue)" aria-hidden />
          <span className="link-title">{t("Weekly report")}</span>
          <span className="link-sub">{t("Your week at a glance")}</span>
        </button>
      </div>
      <button className="link bold tap today-edit" onClick={() => setCustomise(true)} data-testid="customise-today">
        <SlidersHorizontal size={15} aria-hidden /> {t("Customise Today")}
        {offCount > 0 && <span className="muted"> · {offCount === 1 ? t("1 card off") : t("{n} cards off", { n: offCount })}</span>}
      </button>
      <TodayLayoutSheet open={customise} onClose={() => setCustomise(false)} />
    </div>
  );
}

import { EXERCISE_BY_NAME } from "../data/exercises";
import { ReadinessCard } from "../components/Readiness";
import { CameraCoachRow } from "../components/CameraCoach";
import { BuddiesRow } from "../components/Buddies";
import { LiveHeart } from "../components/Devices";
import { HeartWeekCard, WorkoutDetailSheet } from "../components/HeartZones";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Calculator, Check, ChevronRight, Clock, Dumbbell, Flame, Footprints, History, ListChecks, LogIn, LogOut, MoreHorizontal, NotebookPen, Play, Plus, Share, Timer, Trash2, Trophy, Weight } from "lucide-react";
import { locale, t, useLanguage } from "../i18n";
import { exName, useExerciseNames } from "../i18n/exercises";
import { CycleTrainingCard } from "../components/CycleCare";
import { MuscleHeatCard } from "../components/BodyHeat";
import { BlockFeedbackSheet, ProgramTodayCard } from "../components/Programs";
import { WeekStrip } from "../components/WeekStrip";
import { advance, programById } from "../lib/programs";
import { advanceGoal } from "../lib/goals";
import { CALI_PATHS, caliStep } from "../lib/calisthenics";
import { GoalTodayCard, useGoalDue } from "../components/Goals";
import { fmtW, fromUnit, liftUnit, wNum } from "../lib/units";
import { blockOver, blockWeek, isDeload } from "../lib/block";
import { SmartWorkoutCard, WeeklySetsCard } from "../components/ForgeTrain";
import { TreadmillTile } from "../components/Treadmill";
import { IntervalTile } from "../components/IntervalTimer";
import { ExerciseThumb } from "../components/ExercisePicture";
import { workoutCard } from "../lib/export";
import { scheduleRestEnd, shareFile } from "../lib/native";
import { getRest, onRest, setRestTimer } from "../lib/setDone";
import { e1rm, isNewRecord, lastPerformance, personalRecords, recordTimeline, sessionRecords, starterWeight, suggestNext, withStartWeights } from "../lib/records";
import { RecordsTimelineSheet, celebrateRecord } from "../components/Celebrate";
import { ExerciseDetailSheet, ExerciseLibrary } from "../components/ExerciseLibrary";
import { ExerciseMenu, ExerciseNoteSheet, WorkoutSwapSheet } from "../components/WorkoutTools";
import { GymToolsSheet, ProgressLinks, RoutinesSection, RunTracker, StrengthSheet, WorkoutCalendar, runSummary, sessionFromRoutine } from "../components/TrainExtras";
import { warmupSets } from "../lib/lifting";
import { Empty, NumberInput, SPRING, Sheet, Stepper, haptic, showToast, useNow } from "../components/ui";
import { planFor, exerciseKcal, formatDuration, kcalFor, plural, sessionFromPlan, sessionKcal, sessionMinutes, sessionVolume } from "../lib/fitness";
import { round } from "../lib/nutrition";
import { confirmDialog } from "../lib/platform";
import { actions, getState, todayKey, uid, useStore, useTodayKey, weekdayOf, useFirstWeek } from "../lib/store";
import { addDays, workoutWeekStreak } from "../lib/progress";
import type { Exercise, SessionExercise, SetEntry, WorkoutSession } from "../lib/types";

function toSessionExercise(ex: Exercise, minutes?: number): SessionExercise {
  return {
    id: uid(),
    exerciseId: ex.id,
    name: ex.name,
    kind: ex.kind,
    met: ex.met,
    minutes: ex.kind === "cardio" ? (minutes ?? 30) : undefined,
    sets: ex.kind === "strength" ? [0, 1, 2].map(() => ({ reps: 10, weightKg: 0, done: false })) : undefined,
  };
}

/** Share a finished workout as an image card. */
async function shareWorkout(w: WorkoutSession) {
  try {
    const dark = document.documentElement.dataset.theme === "dark" || (document.documentElement.dataset.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    const blob = await workoutCard(w, dark);
    await shareFile(`workout-${w.date}.png`, blob, w.title);
  } catch (e) {
    if ((e as Error).name !== "AbortError") showToast(t("Couldn't share: {msg}", { msg: (e as Error).message }));
  }
}

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, sec) % 60).padStart(2, "0")}`;


/** Countdown between sets. Buzzes when it's over (also from the lock screen and watch in the apps). */
function RestBar({ rest, onChange }: { rest: { endsAt: number; total: number }; onChange: (r: { endsAt: number; total: number } | null) => void }) {
  const now = useNow(250);
  const left = Math.ceil((rest.endsAt - now) / 1000);
  useEffect(() => {
    if (left <= 0) {
      haptic("success");
      showToast(t("Rest over — time for your next set"));
      onChange(null);
    }
  }, [left, onChange]);
  return (
    <motion.div className="rest-bar" role="timer" aria-live="off" aria-label={t("Rest timer")} initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={SPRING}>
      <Timer size={18} />
      <div className="row-main">
        <div className="tabular" style={{ fontWeight: 700, fontSize: 20 }}>
          {mmss(Math.max(0, left))}
        </div>
        <div className="rest-track">
          <div style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / rest.total))})` }} />
        </div>
      </div>
      <button className="btn small secondary" onClick={() => onChange({ endsAt: rest.endsAt + 15000, total: rest.total + 15 })}>
        +15s
      </button>
      <button className="btn small" onClick={() => onChange(null)}>
        {t("Skip")}
      </button>
    </motion.div>
  );
}

export function Train() {
  const firstWeek = useFirstWeek();
  const lang = useLanguage();
  useExerciseNames();
  const profile = useStore((s) => s.profile);
  const sessions = useStore((s) => s.sessions);
  const activeId = useStore((s) => s.activeSessionId);
  const split = useStore((s) => s.split);
  const active = sessions.find((s) => s.id === activeId) ?? null;
  const now = useNow(1000, !!active);
  const [library, setLibrary] = useState<"add" | "log" | "browse" | null>(null);
  const [finishing, setFinishing] = useState(false);
  // Set after a first tap on Finish with most sets still to do; the second tap saves.
  const [finishAnyway, setFinishAnyway] = useState(false);
  useEffect(() => {
    if (!finishing) setFinishAnyway(false);
  }, [finishing]);
  const showRpe = profile.experience !== "beginner";
  // Kept outside the screen so the countdown survives switching tabs.
  const [rest, setRestState] = useState(() => {
    const r = getRest();
    return r && r.endsAt > Date.now() ? r : null;
  });
  // "Set done" on a notification (or the watch) starts the rest too.
  useEffect(() => onRest(setRestState), []);
  const [justFinished, setJustFinished] = useState<WorkoutSession | null>(null);
  const [detail, setDetail] = useState<WorkoutSession | null>(null);
  // Mid-workout: tap an exercise's picture or name to see how it's done.
  const [howTo, setHowTo] = useState<SessionExercise | null>(null);
  const customExercises = useStore((s) => s.customExercises);
  const howToEx: Exercise | null = howTo
    ? (customExercises.find((e) => e.id === howTo.exerciseId || e.name === howTo.name) ??
      EXERCISE_BY_NAME.get(howTo.name) ?? { id: howTo.exerciseId, name: howTo.name, kind: howTo.kind, category: howTo.kind === "cardio" ? "Cardio" : "Strength", met: howTo.met } as Exercise)
    : null;
  // Mid-workout tools: the ⋯ menu, a note, a swap, and a finished exercise opened again.
  const [menuEx, setMenuEx] = useState<SessionExercise | null>(null);
  const [noteEx, setNoteEx] = useState<SessionExercise | null>(null);
  const [swapEx, setSwapEx] = useState<SessionExercise | null>(null);
  const [openEx, setOpenEx] = useState<string | null>(null);
  const [swiping, setSwiping] = useState<string | null>(null);
  const exerciseNotes = useStore((s) => s.exerciseNotes ?? {});
  const [feedbackDay, setFeedbackDay] = useState<{ template: string; title: string } | null>(null);
  const program = useStore((s) => s.program);
  const [tool, setTool] = useState<{ kind: "gym" | "run" | "strength"; kg?: number } | null>(null);
  const setRest = useMemo(
    () => (r: { endsAt: number; total: number } | null) => {
      setRestTimer(r);
      scheduleRestEnd(r?.endsAt ?? null);
    },
    [],
  );
  const records = useMemo(() => personalRecords(sessions), [sessions]);
  const timeline = useMemo(() => recordTimeline(sessions), [sessions]);
  const [timelineOpen, setTimelineOpen] = useState(false);

  // `lang` is a dependency so plan text is rebuilt in the new language.
  const planSwaps = useStore((s) => s.planSwaps);
  const myExercises = useStore((s) => s.customExercises);
  const planOrder = useStore((s) => s.planOrder);
  const block = useStore((s) => s.block);
  const customSplit = useStore((s) => s.customSplit);
  const plan = useMemo(() => planFor({ profile, split, planSwaps, customSplit, planOrder, block }), [profile, split, planSwaps, customSplit, planOrder, block, lang, myExercises]);
  const weekday = weekdayOf(useTodayKey());
  const todaysPlan = plan.days.find((d) => d.weekday === weekday);
  const goalDue = useGoalDue();
  const history = sessions.filter((s) => s.endedAt);
  const weekAgo = Date.now() - 7 * 86400000;
  const week = history.filter((s) => s.startedAt >= weekAgo);

  const clockIn = (title: string, exercises: SessionExercise[] = [], extra: Pick<WorkoutSession, "program" | "planDay" | "goal"> = {}) => {
    actions.clockIn(title, exercises, extra);
    // No pop-up: the workout screen itself says when you clocked in, and a toast would cover its buttons.
    haptic("success");
  };

  const update = (fn: (s: WorkoutSession) => WorkoutSession) => active && actions.updateSession(active.id, fn);
  const updateEx = (exId: string, fn: (e: SessionExercise) => SessionExercise) =>
    update((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === exId ? fn(e) : e)) }));

  /** Take an exercise out of the workout, with Undo. */
  const removeEx = (ex: SessionExercise) => {
    if (!active) return;
    const at = active.exercises.findIndex((e) => e.id === ex.id);
    update((s) => ({ ...s, exercises: s.exercises.filter((e) => e.id !== ex.id) }));
    haptic();
    showToast(t("Removed {name}", { name: exName(ex.name) }), {
      label: t("Undo"),
      run: () => update((s) => (s.exercises.some((e) => e.id === ex.id) ? s : { ...s, exercises: [...s.exercises.slice(0, at), ex, ...s.exercises.slice(at)] })),
    });
  };
  /** Swap to another exercise: the sets not done yet move to it; the ones done stay with the first. */
  const swapTo = (ex: SessionExercise, name: string) => {
    const next = EXERCISE_BY_NAME.get(name);
    if (!next) return;
    const done = (ex.sets ?? []).filter((x) => x.done);
    const todo = (ex.sets ?? []).filter((x) => !x.done).map((x) => ({ ...x, weightKg: 0 }));
    const moved: SessionExercise = { ...toSessionExercise(next), sets: todo.length ? todo : [{ reps: 10, weightKg: 0, done: false }], targetReps: ex.targetReps, restSec: ex.restSec, group: ex.group };
    update((s) => ({
      ...s,
      exercises: s.exercises.flatMap((e) => (e.id !== ex.id ? [e] : done.length ? [{ ...e, sets: done }, moved] : [moved])),
    }));
    showToast(t("Swapped to {name}", { name: exName(name) }));
  };

  const onPick = (ex: Exercise, minutes?: number) => {
    if (library === "log") {
      // Log an activity done earlier without clocking in.
      const end = Date.now();
      const m = minutes ?? 30;
      const session: WorkoutSession = {
        id: uid(),
        date: todayKey(),
        title: ex.name,
        startedAt: end - m * 60000,
        endedAt: end,
        exercises: [toSessionExercise(ex, m)],
        kcal: Math.round(kcalFor(ex.met, profile.weightKg, m)),
      };
      actions.addSession(session);
      showToast(t("Logged {name} · {kcal} kcal", { name: exName(ex.name), kcal: session.kcal }));
      return;
    }
    if (!active) {
      clockIn(ex.kind === "cardio" ? ex.name : t("Workout"), [toSessionExercise(ex, minutes)]);
      return;
    }
    update((s) => ({ ...s, exercises: [...s.exercises, toSessionExercise(ex, minutes)] }));
  };

  if (active) {
    const minutes = sessionMinutes(active, now);
    const kcal = sessionKcal(active, profile.weightKg, now);
    const doneSets = active.exercises.reduce((a, e) => a + (e.sets ?? []).filter((x) => x.done).length, 0);
    // Working sets (not warm-ups) done and planned, for the stats and the bar at the bottom.
    const work = active.exercises.flatMap((e) => (e.kind === "strength" ? (e.sets ?? []).filter((x) => !x.warmup) : []));
    const workTotal = work.length;
    const workDone = work.filter((x) => x.done).length;
    const repsDone = work.filter((x) => x.done).reduce((a, x) => a + x.reps, 0);
    // A bodyweight workout counts reps; "0 kg lifted" says nothing.
    const repsOnly = sessionVolume(active) === 0 && repsDone > 0;
    const complete = (e: SessionExercise) => e.kind === "strength" && (e.sets?.length ?? 0) > 0 && e.sets!.every((x) => x.done);
    // The exercise to do next. In a superset or circuit that's the next one in the round:
    // the first in its group that has done the fewest sets.
    const nowId = (() => {
      const first = active.exercises.find((e) => e.kind === "strength" && !complete(e));
      if (!first?.group) return first?.id;
      const doneOf = (e: SessionExercise) => (e.sets ?? []).filter((x) => x.done).length;
      const members = active.exercises.filter((e) => e.group === first.group && !complete(e));
      const round = Math.min(...members.map(doneOf));
      return members.find((e) => doneOf(e) === round)?.id;
    })();
    const nowIndex = active.exercises.findIndex((e) => e.id === nowId);
    return (
      <div className={`screen workout-screen ${rest ? "resting" : ""}`}>
        <div className="title-row" style={{ marginTop: 14 }}>
          <h1 className="large-title workout-title">{exName(active.title)}</h1>
          <span className="badge" style={{ background: "var(--green-fill)", color: "#fff", marginBottom: 8 }}>
            <span className="pulse" style={{ width: 7, height: 7 }} /> {t("LIVE")}
          </span>
        </div>
        <div className="subtitle" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <LiveHeart />
        </div>

        <div className="card">
          <div className="stat-grid">
            <div className="stat">
              <span className="stat-label">
                <Clock size={13} /> {t("Time")}
              </span>
              <span className="stat-value tabular">{formatDuration(minutes)}</span>
            </div>
            <div className="stat">
              <span className="stat-label">
                <ListChecks size={13} /> {t("Sets")}
              </span>
              <span className="stat-value tabular" data-testid="sets-done">
                {workDone}
                <small>/ {workTotal}</small>
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">
                <Weight size={13} /> {repsOnly ? t("Reps") : t("Volume")}
              </span>
              <span className="stat-value">
                {repsOnly ? repsDone.toLocaleString() : Math.round(wNum(sessionVolume(active))).toLocaleString()}
                {!repsOnly && <small>{liftUnit()}</small>}
              </span>
            </div>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {active.exercises.map((ex) => {
            const folded = complete(ex) && openEx !== ex.id;
            const work = (ex.sets ?? []).filter((x) => !x.warmup);
            const note = exerciseNotes[ex.exerciseId];
            return (
            <motion.div
              key={ex.id}
              layout
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, x: 80 }}
              transition={SPRING}
              className="swipe-wrap"
              style={{ marginTop: 12 }}
            >
              {/* Swipe right to remove: the red edge shows underneath as the card moves. */}
              {swiping === ex.id && (
                <div className="swipe-under" aria-hidden>
                  <Trash2 size={18} /> {t("Remove")}
                </div>
              )}
              <motion.div
                className={`card ex-card${ex.id === nowId ? " now" : ""}${folded ? " folded" : ""}`}
                drag="x"
                dragDirectionLock
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={{ left: 0, right: 0.7 }}
                dragSnapToOrigin
                style={{ touchAction: "pan-y" }}
                onDragStart={() => setSwiping(ex.id)}
                onDragEnd={(_, info) => {
                  setSwiping(null);
                  if (info.offset.x > 120) removeEx(ex);
                }}
                data-testid="workout-exercise"
                // Swiping a card right removes it, so it doesn't also switch tabs.
                data-no-swipe
              >
              {folded ? (
                <button className="ex-folded" onClick={() => setOpenEx(ex.id)} aria-label={t("Show sets of {name}", { name: exName(ex.name) })}>
                  <span className="ex-folded-ok" aria-hidden>
                    <Check size={14} strokeWidth={3} />
                  </span>
                  <ExerciseThumb name={ex.name} size={32} />
                  <span className="row-main">
                    <span className="row-title" style={{ display: "block" }}>
                      {exName(ex.name)}
                    </span>
                    <span className="row-sub" style={{ display: "block" }}>
                      {work.length} × {Math.max(...work.map((x) => x.reps))}
                      {ex.targetReps?.endsWith(" s") ? " s" : ""}
                      {Math.max(...work.map((x) => x.weightKg)) > 0 ? ` @ ${fmtW(Math.max(...work.map((x) => x.weightKg)))}` : ""}
                    </span>
                  </span>
                  <ChevronRight size={16} className="chev" />
                </button>
              ) : (
              <>
              {ex.id === nowId && <div className="ex-now">{t("Now")}</div>}
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                <button className="ex-howto-thumb" onClick={() => setHowTo(ex)} aria-label={t("How to do {name}", { name: exName(ex.name) })}>
                  <ExerciseThumb name={ex.name} size={44} />
                </button>
                <div className="row-main">
                  <div style={{ fontWeight: 600 }}>
                    {ex.group && <span className="superset-tag">{active.exercises.filter((e) => e.group === ex.group).length >= 3 ? t("Circuit") : t("Superset {g}", { g: ex.group })}</span>}
                    <button className="ex-howto-name" onClick={() => setHowTo(ex)} data-testid="ex-howto">
                      {exName(ex.name)}
                    </button>
                  </div>
                  {(() => {
                    // Calories only once there's something to count; the target on its own otherwise.
                    const kcal = round(exerciseKcal(ex, profile.weightKg));
                    // The plan's target for each set: sets × reps at the weight, and how many reps to leave.
                    const work = (ex.sets ?? []).filter((x) => !x.warmup);
                    const kg = (work.find((x) => !x.done) ?? work[0])?.weightKg ?? 0;
                    const target = ex.targetReps ? `${t("Target")} ${work.length} × ${ex.targetReps}${kg > 0 ? ` @ ${fmtW(kg)}` : ""}` : "";
                    const rir = ex.targetRir ? (ex.targetRir === "0" ? t("to the last good rep") : ex.targetRir === "1" ? t("1 rep left") : t("{rir} reps left", { rir: ex.targetRir })) : "";
                    const line = [target, rir, kcal > 0 ? `${kcal} kcal` : ""].filter(Boolean).join(" · ");
                    return line ? <div className="row-sub" style={{ whiteSpace: "normal" }}>{line}</div> : null;
                  })()}
                  {ex.kind === "strength" && (
                    <LiftHistory
                      exerciseId={ex.exerciseId}
                      name={ex.name}
                      targetReps={ex.targetReps}
                      sessionId={active.id}
                      empty={(ex.sets ?? []).every((x) => !x.weightKg && !x.done)}
                      planned={ex.sets?.[0]?.weightKg ?? 0}
                      onUse={(kg) => update((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === ex.id ? { ...e, sets: e.sets?.map((x) => (x.done ? x : { ...x, weightKg: kg })) } : e)) }))}
                    />
                  )}
                </div>
                <button className="icon-btn" aria-label={t("More for {name}", { name: exName(ex.name) })} data-testid="exercise-more" onClick={() => setMenuEx(ex)}>
                  <MoreHorizontal size={18} />
                </button>
              </div>
              {note && (
                <button className="ex-note" onClick={() => setNoteEx(ex)} data-testid="exercise-note">
                  <NotebookPen size={13} /> {note}
                </button>
              )}

              {ex.kind === "cardio" ? (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="muted">{t("Duration")}</span>
                  <Stepper value={ex.minutes ?? 0} step={5} min={0} max={600} format={(v) => `${v} min`} onChange={(v) => updateEx(ex.id, (e) => ({ ...e, minutes: v }))} />
                </div>
              ) : (
                <>
                  <div className={showRpe ? "set-grid" : "set-grid no-rpe"}>
                    <span className="head">{t("Set")}</span>
                    {/* Bodyweight moves: the weight column is weight added (a vest or belt); holds count seconds. */}
                    <span className="head">{EXERCISE_BY_NAME.get(ex.name)?.equipment === "Bodyweight" ? `+${liftUnit()}` : liftUnit()}</span>
                    <span className="head">{/ s$/.test(ex.targetReps ?? "") ? t("Sec") : t("Reps")}</span>
                    {showRpe && (
                      <span className="head" title={t("Effort: 10 = nothing left, 8 = two reps left")}>
                        RPE
                      </span>
                    )}
                    <span />
                    {(ex.sets ?? []).map((set, i) => (
                      <SetRow
                        key={i}
                        index={i}
                        number={(ex.sets ?? []).slice(0, i + 1).filter((x) => !x.warmup && x.kind !== "drop").length}
                        set={set}
                        showRpe={showRpe}
                        onChange={(next) => {
                          // Check for a record against what was done before this set is saved.
                          const record = next.done && !set.done && isNewRecord(getState().sessions, ex.exerciseId, next, active.id);
                          updateEx(ex.id, (e) => ({ ...e, sets: e.sets!.map((s, j) => (j === i ? next : s)) }));
                          if (next.done && !set.done) {
                            if (record) {
                              const before = personalRecords(getState().sessions).find((b) => b.exerciseId === ex.exerciseId)?.e1rm ?? null;
                              celebrateRecord({ name: exName(ex.name), weightKg: next.weightKg, reps: next.reps, before, now: e1rm(next.weightKg, next.reps) });
                            }
                            // In a superset, go straight to the next exercise; rest after the last one.
                            const idx = active.exercises.findIndex((e) => e.id === ex.id);
                            // The next in the round: a later exercise in the group that hasn't done this set yet.
                            const after = ex.group ? active.exercises.slice(idx + 1).find((e) => e.group === ex.group && e.sets?.[i] && !e.sets[i].done) : undefined;
                            if (after) {
                              showToast(t(active.exercises.filter((e) => e.group === ex.group).length >= 3 ? "Next: {name}" : "Superset: on to {name}", { name: exName(after.name) }));
                            } else if (!next.warmup && ex.sets?.[i + 1]?.kind !== "drop") {
                              const secs = ex.restSec ?? 90;
                              setRest({ endsAt: Date.now() + secs * 1000, total: secs });
                              // The end of a round of a circuit: say which round, and where to start again.
                              const circuit = ex.group ? active.exercises.filter((e) => e.group === ex.group) : [];
                              const rounds = Math.max(...circuit.map((e) => e.sets?.length ?? 0));
                              if (circuit.length >= 3 && i + 1 < rounds)
                                showToast(t("Round {n} of {total} done. Rest, then back to {name}", { n: i + 1, total: rounds, name: exName(circuit[0].name) }));
                            }
                          }
                        }}
                      />
                    ))}
                  </div>
                  <div className="btn-row" style={{ flexWrap: "wrap", columnGap: 8 }}>
                    <button
                      className="btn small secondary"
                      style={{ marginTop: 10 }}
                      onClick={() =>
                        updateEx(ex.id, (e) => {
                          const last = e.sets?.[e.sets.length - 1];
                          return { ...e, sets: [...(e.sets ?? []), { reps: last?.reps ?? 10, weightKg: last?.weightKg ?? 0, done: false }] };
                        })
                      }
                    >
                      <Plus size={15} /> {t("Add set")}
                    </button>
                    {complete(ex) && (
                      <button className="btn small secondary" style={{ marginTop: 10 }} onClick={() => setOpenEx(null)}>
                        {t("Fold away")}
                      </button>
                    )}
                  </div>
                </>
              )}
              </>
              )}
              </motion.div>
            </motion.div>
            );
          })}
        </AnimatePresence>

        {active.exercises.length === 0 && (
          <div className="card" style={{ marginTop: 12 }}>
            <Empty icon={<Dumbbell size={28} />}>
              {t("Add the exercises you do for a more accurate calorie count. Until then time is counted as general gym training.")}
            </Empty>
          </div>
        )}

        <div className="spacer" />
        <button className="btn tinted" onClick={() => setLibrary("add")}>
          <Plus size={18} /> {t("Add exercise")}
        </button>
        {/* Room for the bar below, so the last button isn't hidden under it. */}
        <div className="workout-bar-room" />
        <div className="workout-bar" data-testid="workout-bar">
          <div className="row-main">
            {workTotal > 0 ? (
              <>
                <div className="workout-bar-text">
                  <b>{t("Set {n} of {total}", { n: Math.min(workDone + 1, workTotal), total: workTotal })}</b>
                </div>
                {nowIndex >= 0 && <div className="workout-bar-sub">{t("exercise {n} of {total}", { n: nowIndex + 1, total: active.exercises.length })}</div>}
              </>
            ) : (
              <div className="workout-bar-text">
                <b>{formatDuration(minutes)}</b>
              </div>
            )}
          </div>
          {workTotal > 0 && (
            <div className="workout-bar-track" aria-hidden>
              <i style={{ width: `${Math.round((workDone / workTotal) * 100)}%` }} />
            </div>
          )}
          <button className="btn red workout-finish" data-tour="clock-out" onClick={() => setFinishing(true)}>
            <LogOut size={18} /> {t("Finish")}
          </button>
        </div>
        <ExerciseMenu
          exercise={menuEx}
          items={(() => {
            const ex = menuEx;
            if (!ex) return { canUp: false, canDown: false };
            const i = active.exercises.findIndex((e) => e.id === ex.id);
            const heaviest = Math.max(0, ...(ex.sets ?? []).filter((x) => !x.warmup).map((x) => x.weightKg));
            const bodyweight = EXERCISE_BY_NAME.get(ex.name)?.equipment === "Bodyweight";
            const warm = ex.kind === "strength" && !(ex.sets ?? []).some((x) => x.warmup) ? warmupSets(heaviest).length : 0;
            return { warmups: warm, plates: ex.kind === "strength" && !bodyweight, canUp: i > 0, canDown: i >= 0 && i < active.exercises.length - 1 };
          })()}
          onClose={() => setMenuEx(null)}
          onSwap={() => {
            setSwapEx(menuEx);
            setMenuEx(null);
          }}
          onNote={() => {
            setNoteEx(menuEx);
            setMenuEx(null);
          }}
          onWarmup={() => {
            const ex = menuEx!;
            const warm = warmupSets(Math.max(0, ...(ex.sets ?? []).filter((x) => !x.warmup).map((x) => x.weightKg)));
            updateEx(ex.id, (e) => ({ ...e, sets: [...warm.map((w) => ({ reps: w.reps, weightKg: w.kg, done: false, warmup: true })), ...(e.sets ?? [])] }));
            setMenuEx(null);
          }}
          onPlates={() => {
            const ex = menuEx!;
            setMenuEx(null);
            setTool({ kind: "gym", kg: Math.max(0, ...(ex.sets ?? []).map((x) => x.weightKg)) || undefined });
          }}
          onMove={(by) => {
            const ex = menuEx!;
            update((s) => {
              const list = [...s.exercises];
              const i = list.findIndex((e) => e.id === ex.id);
              const j = i + by;
              if (i < 0 || j < 0 || j >= list.length) return s;
              [list[i], list[j]] = [list[j], list[i]];
              return { ...s, exercises: list };
            });
            setMenuEx(null);
          }}
          onRemove={() => {
            const ex = menuEx!;
            setMenuEx(null);
            removeEx(ex);
          }}
        />
        <ExerciseNoteSheet exercise={noteEx} onClose={() => setNoteEx(null)} />
        <WorkoutSwapSheet exercise={swapEx} inWorkout={active.exercises.map((e) => e.name)} onClose={() => setSwapEx(null)} onPick={(name) => swapEx && swapTo(swapEx, name)} />

        <Sheet open={finishing} onClose={() => setFinishing(false)} title={t("Workout summary")}>
          {(() => {
            // A lifter wants the work first: volume, sets and records. Calories come after.
            const vol = sessionVolume(active);
            const prs = sessionRecords(sessions, active);
            const lifted = vol > 0;
            return (
              <div className="card" style={{ textAlign: "center" }} data-testid="finish-summary">
                <div className="muted">{exName(active.title)}</div>
                <div className="big-number" style={{ margin: "8px 0" }} data-testid={lifted ? "finish-volume" : "finish-kcal"}>
                  {lifted ? Math.round(wNum(vol)).toLocaleString() : round(kcal)}
                </div>
                <div className="muted">{lifted ? t("{unit} lifted", { unit: liftUnit() }) : t("kcal burned")}</div>
                <div className="spacer" />
                <div className="stat-grid">
                  <div className="stat">
                    <span className="stat-label" style={{ justifyContent: "center" }}>
                      {t("Sets")}
                    </span>
                    <span className="stat-value">{doneSets}</span>
                  </div>
                  <div className="stat">
                    <span className="stat-label" style={{ justifyContent: "center" }}>
                      {t("Records")}
                    </span>
                    <span className="stat-value" data-testid="finish-records">{prs.length}</span>
                  </div>
                  <div className="stat">
                    <span className="stat-label" style={{ justifyContent: "center" }}>
                      {t("Time")}
                    </span>
                    <span className="stat-value tabular">{formatDuration(minutes)}</span>
                  </div>
                </div>
                {prs.length > 0 && (
                  <div className="row-sub" style={{ marginTop: 10, whiteSpace: "normal" }} data-testid="finish-record-list">
                    <Trophy size={13} style={{ verticalAlign: -2 }} /> {prs.map((r) => `${exName(r.name)} ${fmtW(r.weightKg)} × ${r.reps}`).join(" · ")}
                  </div>
                )}
                {lifted && (
                  <div className="muted" style={{ marginTop: 8 }} data-testid="finish-kcal">
                    {t("{kcal} kcal burned", { kcal: round(kcal) })}
                  </div>
                )}
              </div>
            );
          })()}
          <p className="footnote">{t("Burned calories are added back to today's budget on the Today screen.")}</p>
          {finishAnyway && (
            <p className="finish-warning" role="alert" data-testid="finish-warning">
              {t("You've done {done} of {total} sets. Tap Finish workout again to save it anyway, or Keep going.", {
                done: doneSets,
                total: active.exercises.reduce((a, e) => a + (e.sets ?? []).filter((x) => !x.warmup).length, 0),
              })}
            </p>
          )}
          <div className="spacer" />
          <button
            className="btn green"
            onClick={() => {
              // Clocked in and straight out with nothing done: don't fill the history with an empty workout.
              // Most of the planned sets still to do: check it isn't a slip of the finger.
              const planned = active.exercises.reduce((a, e) => a + (e.sets ?? []).filter((x) => !x.warmup).length, 0);
              if (planned >= 4 && doneSets < planned / 2 && !finishAnyway) {
                setFinishAnyway(true);
                return;
              }
              if (doneSets === 0 && round(kcal) < 1) {
                actions.discardSession(active.id);
                setFinishing(false);
                setRest(null);
                showToast(t("Nothing was logged, so the workout wasn't saved"));
                return;
              }
              actions.clockOut(active.id, kcal);
              haptic("success");
              setFinishing(false);
              setRest(null);
              const saved = getState().sessions.find((x) => x.id === active.id);
              if (saved) setJustFinished(saved);
              // A program moves on to its next workout; a block asks how the day went.
              const prog = getState().program;
              const followed = prog && saved?.program === prog.id ? programById(prog.id) : undefined;
              if (followed && prog && saved) actions.setProgram(advance(followed, prog, saved));
              // A goal challenge moves on to its next workout (and keeps a new best from a test).
              const g = getState().goal;
              let unlocked: string[] = [];
              if (g && saved?.goal === g.id) {
                const next = advanceGoal(g, saved, todayKey());
                actions.setGoal(next);
                // Calisthenics: say which skill steps this workout unlocked.
                if (g.cali && next.cali) unlocked = CALI_PATHS.filter((p) => next.cali!.lv[p] > g.cali!.lv[p]).map((p) => exName(caliStep(next.cali!, p).name));
              }
              const b = getState().block;
              if (saved?.planDay && b && !blockOver(b, todayKey()) && !isDeload(b, blockWeek(b, todayKey()))) setFeedbackDay({ template: saved.planDay, title: saved.title });
              showToast(unlocked.length ? t("New step unlocked: {names}", { names: unlocked.join(", ") }) : t("Workout saved · {kcal} kcal", { kcal: round(kcal) }));
            }}
          >
            <Check size={18} /> {t("Finish workout")}
          </button>
          <div className="spacer" />
          <button className="btn secondary" onClick={() => setFinishing(false)}>
            {t("Keep going")}
          </button>
          <div className="spacer" />
          <button
            className="btn secondary"
            style={{ color: "var(--red)" }}
            onClick={async () => {
              if (await confirmDialog(t("Discard workout?"), t("This workout won't be saved."), t("Discard"))) {
                actions.discardSession(active.id);
                setFinishing(false);
              }
            }}
          >
            {t("Discard workout")}
          </button>
        </Sheet>

        <ExerciseLibrary open={library !== null} onClose={() => setLibrary(null)} onPick={onPick} />
        <GymToolsSheet open={tool?.kind === "gym"} initialKg={tool?.kg} onClose={() => setTool(null)} />
        <ExerciseDetailSheet exercise={howToEx} onClose={() => setHowTo(null)} />
        <AnimatePresence>{rest && <RestBar rest={rest} onChange={setRest} />}</AnimatePresence>
      </div>
    );
  }

  // Start each lift at the weight progressive overload suggests from last time (or a share of it,
  // for a lighter day around a period), and the training block's week.
  // A lift never done before starts at a light first weight (not 0 kg), like a coach would pick.
  const firstKg = (e: SessionExercise) => {
    const next = suggestNext(lastPerformance(sessions, e.exerciseId), e.targetReps, e.exerciseId);
    return next ? next.weightKg : (starterWeight(e.name, profile) ?? 0);
  };
  const planned = (day: NonNullable<typeof todaysPlan>, share = 1) => withStartWeights(sessionFromPlan(day), sessions, profile, share * day.kgFactor);

  // Any workout Forge builds starts each lift at the weight progressive overload suggests.
  const withSuggested = (list: SessionExercise[]) =>
    list.map((e) => {
      const w = firstKg(e);
      return w ? { ...e, sets: e.sets?.map((x) => ({ ...x, weightKg: x.weightKg || w })) } : e;
    });

  // With a plan for today, starting it is the main action; a free workout is the quieter option.
  const hasPlan = !!program || !!todaysPlan;
  // This week, Monday to Sunday: done, planned or rest.
  const monday = addDays(todayKey(), -weekday);
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const key = addDays(monday, i);
    const date = new Date(Date.now() + (i - weekday) * 86400000);
    const done = history.some((s) => s.date === key);
    const p = plan.days.find((d) => d.weekday === i);
    const name = date.toLocaleDateString(locale(), { weekday: "long" });
    return {
      key,
      letter: date.toLocaleDateString(locale(), { weekday: "narrow" }),
      name,
      // A workout not done yet can be dragged to another planned day.
      pos: !done && p ? plan.days.indexOf(p) : -1,
      done,
      today: i === weekday,
      planned: !done && p ? (p.title.trim()[0] ?? "•").toUpperCase() : "",
      label: done ? t("{day}: trained", { day: name }) : p ? t("{day}: {title}", { day: name, title: p.title }) : t("{day}: rest", { day: name }),
    };
  });
  const weekDone = weekDays.filter((d) => d.done).length;
  const weekStreak = workoutWeekStreak(sessions, todayKey());
  const freeClockIn = (hero: boolean) =>
    hero ? (
      <motion.button className="card pressable forge-hero" data-tour="clock-in" style={{ width: "100%", textAlign: "left", display: "block", marginTop: 12 }} onClick={() => clockIn(t("Workout"))}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div className="icon-tile" style={{ width: 52, height: 52, borderRadius: 16, background: "rgba(255,255,255,0.22)" }}>
            <LogIn size={24} />
          </div>
          <div className="row-main">
            <div style={{ fontWeight: 700, fontSize: 20, letterSpacing: "-0.02em" }}>{t("Start workout")}</div>
            <div className="row-sub">{t("Start a free workout — timer and calories run live")}</div>
          </div>
        </div>
      </motion.button>
    ) : (
      <div className="group" style={{ marginTop: 12 }}>
        <button className="row with-icon" data-testid="free-workout" data-tour="clock-in" onClick={() => clockIn(t("Workout"))}>
          <div className="icon-tile" style={{ background: "var(--label-2)" }}>
            <LogIn size={17} />
          </div>
          <div className="row-main">
            <div className="row-title">{t("Free workout")}</div>
            <div className="row-sub">{t("Start without a plan and add exercises as you go")}</div>
          </div>
          <ChevronRight size={16} className="chev" />
        </button>
      </div>
    );
  return (
    <div className="screen">
      <div className="today-top">
        <p className="today-date">
          {t("{n} of {m} workouts this week", { n: weekDone, m: Math.max(weekDone, plan.days.length) })}
        </p>
        {weekStreak > 0 && (
          <div className="title-actions">
            <span className="streak-chip" aria-label={t("{n}-week training streak", { n: weekStreak })}>
              <Flame size={15} /> {t("{n} wk", { n: weekStreak })}
            </span>
          </div>
        )}
      </div>
      <div className="title-line">
        <h1 className="large-title">{t("Train")}</h1>
      </div>
      {firstWeek && <p className="subtitle screen-intro">{t("Start a workout, then tap Finish when you're done.")}</p>}

      <GoalTodayCard onStart={(title, list, id) => clockIn(title, withSuggested(list), { goal: id })} />

      {!hasPlan && freeClockIn(true)}

      {program ? (
        <ProgramTodayCard onStart={(title, list, id) => clockIn(title, list, { program: id })} />
      ) : todaysPlan && goalDue ? (
        // The challenge's workout leads today; the program's day stays one tap away.
        <div className="card train-hero compact" data-tour="todays-plan">
          <div className="kicker">{t("Also on your plan today")}</div>
          <div className="train-compact-row">
            <div style={{ minWidth: 0 }}>
              <div className="train-compact-title">{todaysPlan.title}</div>
              <div className="train-hero-sub">
                {plural(todaysPlan.exercises.length, "exercise")} · ~{todaysPlan.estMinutes} min
              </div>
            </div>
            <button
              className="btn small secondary"
              onClick={() => clockIn(todaysPlan.title, planned(todaysPlan), { planDay: todaysPlan.template })}
              aria-label={t("Start {title}", { title: todaysPlan.title })}
            >
              <Play size={15} aria-hidden /> {t("Start")}
            </button>
          </div>
        </div>
      ) : todaysPlan ? (
        <div className="card train-hero" data-tour="todays-plan">
          <div className="kicker">{t("Today's plan")}</div>
          <div className="train-hero-title">{todaysPlan.title}</div>
          <div className="train-hero-sub">
            {plural(todaysPlan.exercises.length, "exercise")} · ~{todaysPlan.estMinutes} min
          </div>
          <div className="train-tags">
            {todaysPlan.focus
              .split(/\s*[·,]\s*/)
              .filter(Boolean)
              .map((f) => (
                <span className="tag" key={f}>
                  {f}
                </span>
              ))}
          </div>
          <button
            className="btn train-start"
            onClick={() => clockIn(todaysPlan.title, planned(todaysPlan), { planDay: todaysPlan.template })}
            aria-label={t("Start {title}", { title: todaysPlan.title })}
          >
            <Play size={17} aria-hidden /> {t("Start {title}", { title: todaysPlan.title })}
          </button>
        </div>
      ) : (
        <div className="card train-hero" data-tour="todays-plan">
          <div className="kicker">{t("Today's plan")}</div>
          <div className="train-hero-title">{t("Rest day")}</div>
          <div className="train-hero-sub" style={{ whiteSpace: "normal" }}>
            {t("No session planned today. Light cardio or a walk helps recovery.")}
          </div>
        </div>
      )}

      {hasPlan && freeClockIn(false)}

      <CycleTrainingCard onLighter={todaysPlan ? () => clockIn(todaysPlan.title, planned(todaysPlan, 0.8), { planDay: todaysPlan.template }) : undefined} />
      <ReadinessCard
        onLighter={todaysPlan ? () => clockIn(todaysPlan.title, planned(todaysPlan, 0.8), { planDay: todaysPlan.template }) : undefined}
        onRecovery={() => {
          // A recovery session: an easy walk and a stretch.
          const ex = (name: string, minutes: number): SessionExercise | null => {
            const e = EXERCISE_BY_NAME.get(name);
            return e ? { id: uid(), exerciseId: e.id, name: e.name, kind: "cardio", met: e.met, minutes } : null;
          };
          clockIn(t("Recovery"), [ex("Walking, moderate (5 km/h)", 20), ex("Stretching / mobility", 15)].filter((x): x is SessionExercise => !!x));
        }}
      />

      <div className="section-header today-section">{t("This week")}</div>
      <div className="card week-card" data-testid="train-week">
        <WeekStrip days={weekDays} plan={plan} />
        {week.length === 0 ? (
          <p className="footnote week-empty">{t("Workouts you finish this week add up here: time and calories burned.")}</p>
        ) : (
        <div className="stat-grid week-stats">
          <div className="stat">
            <span className="stat-value">{week.length}</span>
            <span className="stat-label">{t("Workouts")}</span>
          </div>
          <div className="stat">
            <span className="stat-value">
              {round(week.reduce((a, s) => a + sessionMinutes(s), 0) / 60, 1)}
              <small>h</small>
            </span>
            <span className="stat-label">{t("Time")}</span>
          </div>
          <div className="stat">
            <span className="stat-value">
              {round(week.reduce((a, s) => a + s.kcal, 0))}
              <small>kcal</small>
            </span>
            <span className="stat-label">{t("Burned")}</span>
          </div>
        </div>
        )}
      </div>

      <div className="section-header today-section">{t("Quick start")}</div>
      <div className="tiles quick-tiles">
        <SmartWorkoutCard onStart={(title, list) => clockIn(title, withSuggested(list))} />
        <IntervalTile />
        <button className="tile" data-tour="log-activity" onClick={() => setLibrary("log")}>
          <div className="icon-tile" style={{ background: "var(--orange)" }}>
            <Flame size={18} />
          </div>
          <div>
            <div className="tile-title">{t("Log activity")}</div>
            <div className="tile-sub">{t("Run, futsal, swim…")}</div>
          </div>
        </button>
        <button className="tile" onClick={() => setLibrary("browse")}>
          <div className="icon-tile" style={{ background: "var(--indigo)" }}>
            <Dumbbell size={18} />
          </div>
          <div>
            <div className="tile-title">{t("Exercise library")}</div>
            <div className="tile-sub">{t("Form cues & calories")}</div>
          </div>
        </button>
        <button className="tile" onClick={() => setTool({ kind: "run" })}>
          <div className="icon-tile" style={{ background: "var(--teal)" }}>
            <Footprints size={18} />
          </div>
          <div>
            <div className="tile-title">{t("Track a run")}</div>
            <div className="tile-sub">{t("GPS distance & pace")}</div>
          </div>
        </button>
        <TreadmillTile />
        <button className="tile" onClick={() => setTool({ kind: "gym" })}>
          <div className="icon-tile" style={{ background: "var(--pink)" }}>
            <Calculator size={18} />
          </div>
          <div>
            <div className="tile-title">{t("Gym tools")}</div>
            <div className="tile-sub">{t("Plates, 1-rep max, warm-up")}</div>
          </div>
        </button>
      </div>

      <div className="section-header today-section">{t("Muscle recovery")}</div>
      <MuscleHeatCard />
      <WeeklySetsCard />

      <RoutinesSection onStart={(r) => clockIn(r.name, sessionFromRoutine(r))} />

      <HeartWeekCard />

      <div className="section-header today-section">{t("Consistency")}</div>
      <WorkoutCalendar />
      <ProgressLinks onStrength={() => setTool({ kind: "strength" })} />

      <div className="section-header today-section">{t("More tools")}</div>
      <div className="group" data-testid="more-tools">
        <CameraCoachRow />
        <BuddiesRow />
      </div>

      <BlockFeedbackSheet day={feedbackDay} onClose={() => setFeedbackDay(null)} />
      {justFinished && (
        <div className="card done-card" style={{ marginTop: 12 }}>
          <div className="row-main">
            <div className="tile-title">{t("Nice work! {title} saved", { title: exName(justFinished.title) })}</div>
            <div className="tile-sub">{t("{kcal} kcal burned. Share it with friends?", { kcal: justFinished.kcal })}</div>
          </div>
          <button className="btn small tinted" onClick={() => shareWorkout(justFinished)}>
            <Share size={15} /> {t("Share")}
          </button>
        </div>
      )}

      {records.length > 0 && (
        <>
          <div className="section-header today-section">{t("Personal records")}</div>
          <div className="group" data-testid="records">
            {records.slice(0, 6).map((r) => (
              <div className="row with-icon" key={r.exerciseId}>
                <div className="icon-tile" style={{ background: "var(--yellow)", color: "#1d1d1f" }}>
                  <Trophy size={16} />
                </div>
                <div className="row-main">
                  <div className="row-title">{exName(r.name)}</div>
                  <div className="row-sub">
                    {fmtW(r.weightKg)} × {r.reps} · {t("est. 1-rep max {w}", { w: fmtW(r.e1rm) })}
                  </div>
                </div>
              </div>
            ))}
            {timeline.length > 0 && (
              <button className="row" onClick={() => setTimelineOpen(true)} style={{ color: "var(--blue)" }} data-testid="records-more">
                <div className="row-main">
                  <div className="row-title" style={{ color: "inherit" }}>
                    {t("Records timeline")}
                  </div>
                </div>
                <span className="row-value">{timeline.length}</span>
                <ChevronRight size={16} className="chev" />
              </button>
            )}
          </div>
          <RecordsTimelineSheet open={timelineOpen} onClose={() => setTimelineOpen(false)} events={timeline} />
        </>
      )}

      <div className="section-header today-section">{t("History")}</div>
      <div className="group">
        {history.length === 0 ? (
          <Empty icon={<History size={28} />}>{t("Your finished workouts will appear here.")}</Empty>
        ) : (
          history.slice(0, 30).map((s) => (
            <div className="row with-icon" key={s.id}>
              <div className="icon-tile" style={{ background: "var(--orange)" }}>
                <Dumbbell size={17} />
              </div>
              <button className="row-main" style={{ textAlign: "left" }} onClick={() => setDetail(s)} aria-label={t("Details of {title}", { title: exName(s.title) })}>
                <div className="row-title">{exName(s.title)}</div>
                <div className="row-sub">
                  {s.kcal} kcal ·{" "}
                  {new Date(s.startedAt).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" })} ·{" "}
                  {s.distanceM ? runSummary(s.distanceM, sessionMinutes(s)) : `${formatDuration(sessionMinutes(s))} · ${plural(s.exercises.length, "exercise")}`}
                  {s.hr ? ` · ♥ ${s.hr.avg}` : ""}
                </div>
              </button>
              <button className="icon-btn" aria-label={t("Share {title}", { title: s.title })} onClick={() => shareWorkout(s)}>
                <Share size={15} />
              </button>
              <button
                className="icon-btn"
                aria-label={t("Delete {title}", { title: s.title })}
                onClick={() => {
                  actions.discardSession(s.id);
                  showToast(t("Deleted {title}", { title: s.title }), { label: t("Undo"), run: () => actions.addSession(s) });
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))
        )}
      </div>

      <WorkoutDetailSheet session={detail} onClose={() => setDetail(null)} />
      <GymToolsSheet open={tool?.kind === "gym"} initialKg={tool?.kg} onClose={() => setTool(null)} />
      <RunTracker open={tool?.kind === "run"} onClose={() => setTool(null)} />
      <StrengthSheet open={tool?.kind === "strength"} onClose={() => setTool(null)} />
      <ExerciseLibrary
        open={library !== null}
        onClose={() => setLibrary(null)}
        onPick={library === "browse" ? undefined : onPick}
        pickLabel={library === "log" ? t("Log activity") : t("Start with this")}
      />
    </div>
  );
}

/** Last time's sets and what to do today (progressive overload). */
function LiftHistory({
  exerciseId,
  name,
  targetReps,
  sessionId,
  empty,
  planned,
  onUse,
}: {
  exerciseId: string;
  name: string;
  targetReps?: string;
  sessionId: string;
  /** No weights typed in yet. */
  empty: boolean;
  /** The weight the plan put in (a challenge's kettlebell): a different starting weight would only confuse. */
  planned?: number;
  onUse: (kg: number) => void;
}) {
  useLanguage();
  const sessions = useStore((s) => s.sessions);
  const profile = useStore((s) => s.profile);
  const last = lastPerformance(sessions, exerciseId, sessionId);
  if (!last) {
    // Never done before: a light first weight (filled in already when Forge built the workout).
    const kg = starterWeight(name, profile);
    if (kg == null || (planned && Math.abs(planned - kg) > 0.01)) return null;
    return (
      <div className="lift-history" data-testid="starter-weight">
        {t("First time? Start around {w} and stop with 2–3 reps to spare.", { w: fmtW(kg) })}{" "}
        {empty && (
          <button className="btn small tinted" style={{ marginTop: 8 }} onClick={() => onUse(kg)}>
            {t("Use {w}", { w: fmtW(kg) })}
          </button>
        )}
      </div>
    );
  }
  const next = suggestNext(last, targetReps, exerciseId);
  const top = Math.max(...last.sets.map((x) => x.weightKg));
  return (
    <div className="lift-history">
      {t("Last time")}: {fmtW(top)} × {last.sets.filter((x) => x.weightKg === top).map((x) => x.reps).join(", ")}
      {next && <div className="lift-next">↗ {next.text}</div>}
    </div>
  );
}

type SetType = "work" | "warmup" | "drop" | "failure";
const SET_TYPES: SetType[] = ["work", "warmup", "drop", "failure"];
const typeOf = (s: SetEntry): SetType => (s.warmup ? "warmup" : (s.kind ?? "work"));
const withType = (s: SetEntry, type: SetType): SetEntry => {
  const { warmup: _w, kind: _k, ...rest } = s;
  return type === "warmup" ? { ...rest, warmup: true } : type === "work" ? rest : { ...rest, kind: type };
};
const TYPE_NAME: Record<SetType, string> = { work: "Working set", warmup: "Warm-up set", drop: "Drop set", failure: "Set to failure" };
const RPES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

function SetRow({
  index,
  number,
  set,
  showRpe,
  onChange,
}: {
  index: number;
  /** Its number among the working sets (warm-ups and drop sets aren't counted). */
  number: number;
  set: SetEntry;
  /** Effort (RPE) is jargon for someone new to the gym: shown from intermediate up. */
  showRpe: boolean;
  onChange: (s: SetEntry) => void;
}) {
  useLanguage();
  const type = typeOf(set);
  const badge = type === "warmup" ? "W" : type === "drop" ? "D" : type === "failure" ? "F" : String(number);
  return (
    <>
      <button
        className={`set-type set-${type}`}
        data-testid="set-type"
        aria-label={t("Set {n}: {type}. Tap to change", { n: index + 1, type: t(TYPE_NAME[type]) })}
        title={t(TYPE_NAME[type])}
        onClick={() => {
          haptic("light");
          onChange(withType(set, SET_TYPES[(SET_TYPES.indexOf(type) + 1) % SET_TYPES.length]));
        }}
      >
        {badge}
      </button>
      <NumberInput className="num-input" style={{ width: "100%" }} value={wNum(set.weightKg)} max={2000} emptyValue={0} placeholder="0" aria-label={t("Set {n} weight", { n: index + 1 })} onChange={(v) => onChange({ ...set, weightKg: fromUnit(v) })} />
      <NumberInput className="num-input" style={{ width: "100%" }} integer value={set.reps} max={1000} emptyValue={0} placeholder="0" aria-label={t("Set {n} reps", { n: index + 1 })} onChange={(v) => onChange({ ...set, reps: v })} />
      {showRpe && (
      <select
        className={`rpe-select${set.rpe ? " on" : ""}`}
        value={set.rpe ?? ""}
        aria-label={t("Set {n} effort (RPE)", { n: index + 1 })}
        onChange={(e) => {
          const { rpe: _r, ...rest } = set;
          onChange(e.target.value ? { ...rest, rpe: Number(e.target.value) } : rest);
        }}
      >
        <option value="">–</option>
        {RPES.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      )}
      <button
        className={`check ${set.done ? "on" : ""}`}
        aria-label={set.done ? t("Mark set not done") : t("Mark set done")}
        aria-pressed={set.done}
        onClick={() => {
          if (!set.done) haptic("light");
          onChange({ ...set, done: !set.done });
        }}
      >
        <Check size={18} strokeWidth={3} />
      </button>
    </>
  );
}

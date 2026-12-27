import { useMemo, useRef, useState } from "react";
import { Camera, Check, ChevronRight, Flag, LogIn, Trophy } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { exName, useExerciseNames } from "../i18n/exercises";
import { GOALS, MAX_DAYS, goalById, goalFit, goalProgress, goalWorkout, lengthChoices, startGoal, totalWorkouts, type GoalDef, type GoalWorkout } from "../lib/goals";
import { sum, targets } from "../lib/nutrition";
import { savePhoto, shrinkPhoto } from "../lib/photos";
import { confirmDialog, isNative, pickNativePhoto } from "../lib/platform";
import { waterGoalMl } from "../lib/progress";
import { DEFAULT_STEP_GOAL } from "../lib/steps";
import { actions, uid, useStore, useTodayKey } from "../lib/store";
import type { SessionExercise } from "../lib/types";
import { CaliPaths, CaliSetup, CaliTestCompare } from "./Calisthenics";
import { KbSetup, bellKg, bellLabel } from "./Kettlebell";
import { suggestKg } from "../lib/kettlebell";
import { startCali, type CaliEquip, type CaliTest } from "../lib/calisthenics";
import { ExerciseThumb } from "./ExercisePicture";
import { Bar, NumberInput, Sheet, Switch, haptic, showToast } from "./ui";

const fmt1 = (n: number) => (Math.round(n * 10) / 10).toString();

/** How an exercise of a goal workout reads: "3 × 12", "3 × 45 s", "1 × max" or "20 min". */
function setsText(e: SessionExercise) {
  if (e.kind === "cardio") return t("{n} min", { n: e.minutes ?? 0 });
  const n = e.sets?.length ?? 0;
  return e.targetReps === "max" ? t("{n} × as many as you can", { n }) : `${n} × ${e.targetReps ?? ""}`;
}

/** The exercises of a workout, short. Runs of the same move (push-up ladders) read as one line: "5 · 5 · 4 · max". */
function WorkoutList({ workout, thumbs }: { workout: GoalWorkout; thumbs?: boolean }) {
  if (workout.rows)
    return (
      <div className="program-lifts goal-lifts">
        {workout.rows.map(([label, vars, amount, avars], i) => (
          <div key={i} className="program-lift">
            {thumbs && <ExerciseThumb name={workout.exercises[Math.min(i, workout.exercises.length - 1)].name} size={30} />}
            <span className="row-main">{t(label, vars)}</span>
            <span className="muted tabular">{t(amount, avars)}</span>
          </div>
        ))}
      </div>
    );
  const groups: SessionExercise[][] = [];
  for (const e of workout.exercises) {
    const prev = groups[groups.length - 1];
    if (prev && prev[0].name === e.name && e.kind === "strength" && (e.sets?.length ?? 0) === 1 && (prev[0].sets?.length ?? 0) === 1) prev.push(e);
    else groups.push([e]);
  }
  return (
    <div className="program-lifts goal-lifts">
      {groups.map((g) => (
        <div key={g[0].id} className="program-lift">
          {thumbs && <ExerciseThumb name={g[0].name} size={30} />}
          <span className="row-main">{exName(g[0].name)}</span>
          <span className="muted tabular">{g.length > 1 ? g.map((e) => (e.targetReps === "max" ? t("max reps") : e.targetReps)).join(" · ") : setsText(g[0])}</span>
        </div>
      ))}
    </div>
  );
}

/** Plan tab: the goal challenges, and the one being done. */
export function GoalsSection() {
  useLanguage();
  const goal = useStore((s) => s.goal);
  const sessions = useStore((s) => s.sessions);
  const today = useTodayKey();
  const [list, setList] = useState(false);
  const [picked, setPicked] = useState<GoalDef | null>(null);
  const active = goal ? goalById(goal.id) : undefined;
  const p = goal ? goalProgress(goal, sessions, today) : null;
  return (
    <>
      <div className="section-header">{t("Goal challenges")}</div>
      <button className="card pressable goal-entry" onClick={() => (active ? setPicked(active) : setList(true))} data-testid="goals-card" data-tour="goals">
        <div className="goal-emoji" aria-hidden>
          {active?.emoji ?? "🎯"}
        </div>
        <div className="row-main">
          <div className="tile-title">{active ? t(active.title) : t("Pick a goal, get a plan")}</div>
          <div className="row-sub" style={{ whiteSpace: "normal" }}>
            {active && p ? (p.complete ? t("Done! Challenge complete.") : t("Day {day} of {days} · workout {n} of {total}", { day: Math.min(p.day, p.days), days: p.days, n: Math.min(goal!.done + 1, p.total), total: p.total })) : t("Visible abs, first pull-up, first 5 km and more, each with day-by-day workouts")}
          </div>
        </div>
        <ChevronRight size={16} className="chev" />
      </button>
      {active && (
        <button className="btn small secondary goal-all" onClick={() => setList(true)}>
          {t("See all goal challenges")}
        </button>
      )}

      <Sheet open={list} onClose={() => setList(false)} title={t("Goal challenges")}>
        <p className="footnote" style={{ marginTop: 0 }}>
          {t("Pick a goal and Forge plans every workout until you get there. The workouts show up on Train, and a missed day moves the plan later instead of failing you.")}
        </p>
        <div className="group" data-testid="goal-list">
          {GOALS.map((g) => (
            <button key={g.id} className="row" onClick={() => setPicked(g)}>
              <span className="goal-emoji small" aria-hidden>
                {g.emoji}
              </span>
              <div className="row-main">
                <div className="row-title">{t(g.title)}</div>
                <div className="row-sub" style={{ whiteSpace: "normal" }}>
                  {g.cut ? t("Length worked out for you") : t("{n} days", { n: g.days })} · {t(g.kind)}
                </div>
              </div>
              {goal?.id === g.id && <Check size={16} color="var(--green)" aria-label={t("In progress")} />}
              <ChevronRight size={16} className="chev" />
            </button>
          ))}
        </div>
      </Sheet>

      <GoalSheet
        def={picked}
        onClose={() => setPicked(null)}
        onStarted={() => {
          setPicked(null);
          setList(false);
        }}
      />
    </>
  );
}

/** One goal: what it is, how long it takes for you, the first workout, and Start. */
export function GoalSheet({ def, onClose, onStarted }: { def: GoalDef | null; onClose: () => void; onStarted: () => void }) {
  useLanguage();
  useExerciseNames();
  const profile = useStore((s) => s.profile);
  const goal = useStore((s) => s.goal);
  const sessions = useStore((s) => s.sessions);
  const today = useTodayKey();
  const fit = useMemo(() => (def ? goalFit(def, profile) : null), [def, profile]);
  const choices = useMemo(() => (def && fit ? lengthChoices(def, fit) : []), [def, fit]);
  const [days, setDays] = useState<number | null>(null);
  const [best, setBest] = useState<number | null>(null);
  const [cut, setCut] = useState(true);
  const [equip, setEquip] = useState<CaliEquip>("bar");
  const [test, setTest] = useState<CaliTest>({ push: 10, pull: 0, squat: 20, plank: 30 });
  const [kbKg, setKbKg] = useState<number | null>(null);
  if (!def || !fit) return (
      <Sheet open={false} onClose={onClose} title="">
        {null}
      </Sheet>
    );
  const mine = goal?.id === def.id ? goal : null;
  const length = mine?.days ?? days ?? fit.days;
  const bestNow = best ?? def.ask?.start ?? 0;
  const cali = def.id === "cali28" ? startCali(equip, equip === "floor" ? { ...test, pull: 0 } : test) : undefined;
  const kbSuggest = suggestKg(profile);
  const kb = def.id === "kb28" ? { kg: kbKg ?? bellKg(kbSuggest) } : undefined;
  const preview = goalWorkout(def, { days: length, best: bestNow, cali, kb }, 0);
  const total = totalWorkouts(def, length);
  const p = mine ? goalProgress(mine, sessions, today) : null;
  return (
    <Sheet
      open={!!def}
      onClose={() => {
        setDays(null);
        setBest(null);
        onClose();
      }}
      title={t(def.title)}
      full
    >
      <p className="footnote" style={{ marginTop: 0 }}>
        {t(def.detail)}
      </p>
      <div className="program-facts">
        <span>{t(def.kind)}</span>
        <span>{t("{n} workouts", { n: total })}</span>
      </div>

      {def.id === "abs" && fit.bodyFat !== undefined && (
        <div className="card goal-fit" data-testid="goal-fit">
          <div className="kicker">{t("For you")}</div>
          <div className="goal-fit-big">{t("About {n} days", { n: fit.days })}</div>
          <p className="row-sub" style={{ whiteSpace: "normal" }}>
            {fit.loseKg! > 0.1
              ? t("Your body fat is about {bf}%. Abs usually show at around {target}%, so that's about {kg} kg of fat to lose at {rate} kg a week.", { bf: Math.round(fit.bodyFat), target: fit.target!, kg: fmt1(fit.loseKg!), rate: fmt1(fit.rate!) })
              : t("Your body fat is about {bf}%, already around where abs show. 30 days of core work and steady eating can bring them out.", { bf: Math.round(fit.bodyFat) })}
          </p>
          {fit.capped && <p className="row-sub" style={{ whiteSpace: "normal" }}>{t("That's longer than one challenge, so this plan covers the first {n} days. Start another when it ends.", { n: MAX_DAYS })}</p>}
          <p className="footnote" style={{ marginBottom: 0 }}>
            {t("Worked out from your height, weight, age and sex: a rough guide, not a measurement. Crunches strengthen the muscles; eating less is what uncovers them.")}
          </p>
        </div>
      )}
      {def.id === "lose5" && (
        <div className="card goal-fit" data-testid="goal-fit">
          <div className="kicker">{t("For you")}</div>
          {fit.ok ? (
            <>
              <div className="goal-fit-big">{t("About {n} days", { n: fit.days })}</div>
              <p className="row-sub" style={{ whiteSpace: "normal" }}>
                {t("At a safe {rate} kg a week for your weight. Faster than that mostly loses water and muscle.", { rate: fmt1(fit.rate!) })}
              </p>
            </>
          ) : (
            <p className="row-sub" style={{ whiteSpace: "normal" }}>{t("Losing 5 kg would take you below a healthy weight for your height. Try Visible abs or Stronger glutes and legs instead.")}</p>
          )}
        </div>
      )}

      {mine && p ? (
        <>
          <div className="section-header">{t("Your progress")}</div>
          <div className="card">
            <div className="row-sub">{t("Workout {n} of {total}", { n: Math.min(mine.done, p.total), total: p.total })}</div>
            <div style={{ marginTop: 6 }}>
              <Bar value={mine.done} max={p.total} color="var(--accent-fill)" />
            </div>
            {mine.kb && <p className="row-sub" style={{ marginTop: 8 }}>{t("Your kettlebell: {weight}", { weight: bellLabel(mine.kb.kg) })}</p>}
            {mine.best !== undefined && def.ask && <p className="row-sub" style={{ marginTop: 8 }}>{t("Your best: {n}", { n: def.ask.unit === "s" ? t("{n} s", { n: mine.best }) : mine.best })}</p>}
          </div>
          {mine.cali && (
            <>
              <CaliTestCompare cali={mine.cali} />
              <div className="section-header">{t("Skill paths")}</div>
              <CaliPaths cali={mine.cali} />
            </>
          )}
          <button
            className="btn secondary"
            style={{ marginTop: 14 }}
            onClick={async () => {
              if (!(await confirmDialog(t("Leave {name}?", { name: t(def.title) }), t("Your workouts stay in your history."), t("Leave")))) return;
              actions.setGoal(null);
              showToast(t("Left {name}", { name: t(def.title) }));
              onClose();
            }}
          >
            {t("Leave challenge")}
          </button>
        </>
      ) : (
        <>
          {choices.length > 1 && fit.ok && (
            <>
              <div className="section-header">{t("Length")}</div>
              <div className="goal-lengths" role="radiogroup" aria-label={t("Length")}>
                {choices.map((c) => (
                  <button
                    key={c.days}
                    role="radio"
                    aria-checked={length === c.days}
                    className={`goal-length${length === c.days ? " on" : ""}`}
                    onClick={() => setDays(c.days)}
                  >
                    <b>{t("{n} days", { n: c.days })}</b>
                    <small>{c.days === fit.days ? t("Your pace") : t("Slower, easier")}</small>
                  </button>
                ))}
              </div>
              <p className="footnote" data-testid="goal-length-note">{t("Shorter than {n} days would be too fast for you: losing more than about 1% of your weight a week costs muscle.", { n: fit.days })}</p>
            </>
          )}
          {def.ask && (
            <>
              <div className="section-header">{t("Where you are now")}</div>
              <div className="group">
                <div className="field">
                  <label htmlFor="goal-best">{t(def.ask.label)}</label>
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <NumberInput id="goal-best" className="num-input" style={{ width: 72 }} value={bestNow} min={def.ask.min} max={def.ask.unit === "s" ? 600 : 100} emptyValue={def.ask.min} onChange={setBest} />
                    {def.ask.unit === "s" ? t("sec") : ""}
                  </span>
                </div>
              </div>
              <p className="footnote">{t("Your first workouts are sized from this. Guess if you're not sure: test days in the plan correct it.")}</p>
            </>
          )}
          {cali && (
            <>
              <CaliSetup equip={equip} test={test} onEquip={setEquip} onTest={setTest} />
              <div className="section-header">{t("Where you start")}</div>
              <CaliPaths cali={cali} />
            </>
          )}
          {kb && <KbSetup kg={kb.kg} suggested={kbSuggest} onKg={setKbKg} />}
          {def.cut && fit.ok && profile.goal !== "lose" && (
            <div className="group" style={{ marginTop: 14 }}>
              <div className="field">
                <span>{t("Set my goal to lose fat (a lower calorie target)")}</span>
                <Switch checked={cut} onChange={setCut} label={t("Set my goal to lose fat (a lower calorie target)")} />
              </div>
            </div>
          )}
          <div className="section-header">{t("First workout: {title}", { title: t(preview.title) })}</div>
          {preview.note && <p className="row-sub" style={{ whiteSpace: "normal", marginBottom: 8 }}>{t(preview.note[0], preview.note[1])}</p>}
          <div className="card" style={{ paddingTop: 6, paddingBottom: 6 }}>
            <WorkoutList workout={preview} thumbs />
          </div>
          <button
            className="btn"
            style={{ marginTop: 14 }}
            data-testid="start-goal"
            disabled={!fit.ok}
            onClick={async () => {
              if (goal && goal.id !== def.id) {
                const other = goalById(goal.id);
                if (!(await confirmDialog(t("Switch to {name}?", { name: t(def.title) }), t("This ends {name}. Your workouts stay in your history.", { name: t(other?.title ?? "") }), t("Switch")))) return;
              }
              actions.setGoal(startGoal(def, length, today, def.ask ? bestNow : undefined, cali, kb));
              if (def.cut && cut && profile.goal !== "lose") actions.updateProfile({ goal: "lose" });
              haptic("success");
              showToast(t("Challenge started: {name}", { name: t(def.title) }));
              setDays(null);
              setBest(null);
              onStarted();
            }}
          >
            {t("Start {name}", { name: t(def.title) })}
          </button>
        </>
      )}
    </Sheet>
  );
}

/** A box ticked or not, for the day's checklist. */
function Tick({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={`goal-tick${on ? " on" : ""}`} role="img" aria-label={`${label}: ${on ? t("done") : t("not yet")}`}>
      <span className="goal-tick-box" aria-hidden>
        {on && <Check size={12} strokeWidth={3} />}
      </span>
      {label}
    </span>
  );
}

/** Train tab: today in the goal challenge, with its workout ready to start. */
/** Whether a goal challenge has a workout waiting today (Train then puts it first and the program's day second). */
export function useGoalDue() {
  const goal = useStore((s) => s.goal);
  const sessions = useStore((s) => s.sessions);
  const today = useTodayKey();
  if (!goal || !goalById(goal.id)) return false;
  const p = goalProgress(goal, sessions, today);
  return p.due && !p.complete;
}

export function GoalTodayCard({ onStart }: { onStart: (title: string, exercises: SessionExercise[], goalId: string) => void }) {
  useLanguage();
  useExerciseNames();
  const goal = useStore((s) => s.goal);
  const sessions = useStore((s) => s.sessions);
  const profile = useStore((s) => s.profile);
  const log = useStore((s) => s.log);
  const days = useStore((s) => s.days);
  const photos = useStore((s) => s.photos);
  const today = useTodayKey();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  if (!goal) return null;
  const def = goalById(goal.id);
  if (!def) return null;
  const p = goalProgress(goal, sessions, today);
  const tg = targets(profile);
  const eaten = sum(log.filter((e) => e.date === today).map((e) => e.nutrients));
  const day = days.find((d) => d.id === today);
  const stepGoal = profile.stepGoal || DEFAULT_STEP_GOAL;
  const photoTaken = photos.some((x) => x.date === today);
  const addPhoto = async (file: File | null | undefined) => {
    if (!file) return;
    try {
      const data = await shrinkPhoto(file);
      const id = uid();
      await savePhoto(id, data);
      actions.addPhoto({ id, date: today, createdAt: Date.now() });
      haptic("success");
      showToast(t("Photo saved to your progress photos"));
    } catch {
      showToast(t("Couldn't save that photo."));
    }
  };
  const takePhoto = async () => {
    if (!isNative) return input.current?.click();
    try {
      await addPhoto(await pickNativePhoto("camera"));
    } catch {
      showToast(t("Couldn't open the camera or photos. Allow access in Settings."));
    }
  };

  if (p.complete) {
    return (
      <div className="card goal-card done" data-testid="goal-today" style={{ marginTop: 12 }}>
        <div className="goal-done-icon" aria-hidden>
          <Trophy size={26} />
        </div>
        <div className="kicker">{t("Challenge complete")}</div>
        <div className="heat-title">{t(def.title)}</div>
        <p className="row-sub" style={{ whiteSpace: "normal" }}>
          {goal.best !== undefined && def.ask ? t("All {n} workouts done. Your best now: {best}.", { n: p.total, best: def.ask.unit === "s" ? t("{n} s", { n: goal.best }) : goal.best }) : t("All {n} workouts done. That's a badge.", { n: p.total })}
        </p>
        <button
          className="btn"
          style={{ marginTop: 12 }}
          onClick={() => {
            actions.completeGoal(goal);
            haptic("success");
            showToast(t("Badge earned: {name}", { name: t(def.title) }));
          }}
        >
          <Flag size={17} /> {t("Collect badge")}
        </button>
      </div>
    );
  }

  const next = goalWorkout(def, goal, goal.done);
  const lateBy = p.behind;
  return (
    <div className="card goal-card" data-testid="goal-today" style={{ marginTop: 12 }}>
      <button className="goal-card-head" onClick={() => setOpen(true)} aria-label={t("About {name}", { name: t(def.title) })}>
        <span className="goal-emoji small" aria-hidden>
          {def.emoji}
        </span>
        <span className="row-main">
          <span className="heat-kicker" style={{ display: "block" }}>
            {t(def.title)}
          </span>
        </span>
        <ChevronRight size={16} className="chev" />
      </button>
      <div style={{ marginTop: 8 }}>
        <Bar value={goal.done} max={p.total} color="var(--accent-fill)" />
      </div>
      <div className="row-sub" style={{ marginTop: 6 }}>
        {t("Day {day} of {days}", { day: Math.min(p.day, p.days), days: p.days })} · {t("{n} of {total} workouts", { n: goal.done, total: p.total })}
        {lateBy > 0 ? ` · ${t("the plan moved {n} days later", { n: Math.ceil((lateBy * 7) / def.perWeek) })}` : ""}
      </div>

      {p.due ? (
        <>
          <div className="heat-title" style={{ marginTop: 12 }}>
            {t(next.title)}
          </div>
          {next.note && <p className="row-sub" style={{ whiteSpace: "normal" }}>{t(next.note[0], next.note[1])}</p>}
          {/* The button first, so it's on screen on a small phone; the list says what's in it. */}
          <button className="btn" style={{ margin: "10px 0 8px" }} data-testid="start-goal-workout" onClick={() => onStart(`${t(def.title)} · ${t(next.title)}`, next.exercises, def.id)}>
            <LogIn size={18} /> {t("Start {title}", { title: t(next.title) })}
          </button>
          <WorkoutList workout={next} />
        </>
      ) : (
        <p className="row-sub goal-rest" style={{ whiteSpace: "normal", marginTop: 12 }}>
          {p.doneToday ? t("Today's workout is done. Next: {title}.", { title: t(next.title) }) : t("Rest day for this challenge. Next: {title}.", { title: t(next.title) })}
        </p>
      )}

      <div className="goal-ticks" aria-label={t("Today's checklist")}>
        {(p.due || p.doneToday) && <Tick on={p.doneToday} label={t("Workout")} />}
        <Tick on={eaten.protein >= tg.protein * 0.95} label={t("Protein")} />
        {def.steps && <Tick on={(day?.steps ?? 0) >= stepGoal} label={t("Steps")} />}
        <Tick on={(day?.waterMl ?? 0) >= waterGoalMl(profile)} label={t("Water")} />
      </div>

      {p.photoDay && !photoTaken && (
        <button className="goal-photo" onClick={takePhoto}>
          <Camera size={16} /> {t("Photo day: take a progress photo to see the change later")}
        </button>
      )}
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => addPhoto(e.target.files?.[0])} />
      <GoalSheet def={open ? def : null} onClose={() => setOpen(false)} onStarted={() => setOpen(false)} />
    </div>
  );
}

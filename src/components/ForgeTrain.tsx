import { useMemo, useState } from "react";
import { BarChart3, ChevronRight, Shuffle, Sparkles } from "lucide-react";
import { t, tIn, useLanguage } from "../i18n";
import { exName, useExerciseNames } from "../i18n/exercises";
import { MUSCLE_GROUPS } from "../data/exercisePools";
import { FOCUSES, sessionFromSmart, smartWorkout, type Focus } from "../lib/smartWorkout";
import { weeklyVolume } from "../lib/volume";
import { useStore } from "../lib/store";
import type { SessionExercise } from "../lib/types";
import { ExerciseThumb } from "./ExercisePicture";
import { Segmented, Sheet, haptic } from "./ui";

const MINUTES = ["20", "30", "45", "60", "75"] as const;

/**
 * "Smart workout": pick the minutes you have and a focus (or Auto), and Forge builds a session from
 * recovered muscles that still need sets this week. Start it, or shuffle for another.
 */
export function SmartWorkoutCard({ onStart }: { onStart: (title: string, exercises: SessionExercise[]) => void }) {
  useLanguage();
  useExerciseNames();
  const profile = useStore((s) => s.profile);
  const sessions = useStore((s) => s.sessions);
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState<(typeof MINUTES)[number]>("45");
  const [focus, setFocus] = useState<Focus>("auto");
  const [seed, setSeed] = useState(1);
  const workout = useMemo(
    () => (open ? smartWorkout({ profile, sessions, minutes: Number(minutes), focus, seed }) : null),
    [open, profile, sessions, minutes, focus, seed],
  );
  const groupName = (g: string) => tIn("muscle", MUSCLE_GROUPS.find((m) => m.id === g)?.label ?? g);
  return (
    <>
      <button className="tile smart-tile" onClick={() => setOpen(true)} data-testid="smart-workout" data-tour="smart-workout">
        <div className="icon-tile" style={{ background: "var(--accent-fill)" }}>
          <Sparkles size={18} />
        </div>
        <div>
          <div className="tile-title">{t("Smart workout")}</div>
          <div className="tile-sub">{t("Built for today")}</div>
        </div>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Smart workout")}>
        <p className="footnote" style={{ marginTop: 0 }}>
          {t("Built from muscles that are recovered and still need sets this week, with what you can do where you train.")}
        </p>
        <div className="section-header">{t("Time")}</div>
        <Segmented ariaLabel={t("Time")} value={minutes} onChange={setMinutes} options={MINUTES.map((m) => ({ value: m, label: `${m}′` }))} />
        <div className="section-header">{t("Focus")}</div>
        <div className="chip-wrap" role="radiogroup" aria-label={t("Focus")}>
          {FOCUSES.map((f) => (
            <button key={f.id} role="radio" aria-checked={focus === f.id} className={`chip${focus === f.id ? " active" : ""}`} onClick={() => setFocus(f.id)}>
              {t(f.label)}
            </button>
          ))}
        </div>
        {workout && (
          <>
            <div className="smart-head">
              <div>
                <div className="heat-kicker">{focus === "auto" ? t("Today: {list}", { list: workout.groups.map(groupName).join(" · ") }) : t(workout.title)}</div>
                <div className="heat-title">
                  {t("{n} exercises", { n: workout.exercises.length })} · ~{workout.minutes} min
                </div>
              </div>
              <button
                className="icon-btn"
                aria-label={t("Another workout")}
                onClick={() => {
                  haptic("light");
                  setSeed((s) => s + 1);
                }}
              >
                <Shuffle size={17} />
              </button>
            </div>
            {workout.exercises.length ? (
              <div className="group" data-testid="smart-list">
                {workout.exercises.map((e) => (
                  <div className="row" key={e.name}>
                    <ExerciseThumb name={e.name} size={40} />
                    <div className="row-main">
                      <div className="row-title" style={{ whiteSpace: "normal" }}>
                        {exName(e.name)}
                      </div>
                      <div className="row-sub">
                        {groupName(e.group)} · {t("{sets} × {reps}", { sets: e.sets, reps: e.reps })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="footnote">{t("Everything is still recovering. A walk or some stretching is the best workout today.")}</p>
            )}
            <button
              className="btn"
              style={{ marginTop: 14 }}
              disabled={!workout.exercises.length}
              onClick={() => {
                setOpen(false);
                onStart(focus === "auto" ? t("Smart workout") : t(workout.title), sessionFromSmart(workout));
              }}
            >
              {t("Start this workout")}
            </button>
          </>
        )}
      </Sheet>
    </>
  );
}

/** Hard sets per muscle in the last 7 days against the usual growth range. */
export function WeeklySetsCard() {
  useLanguage();
  const sessions = useStore((s) => s.sessions);
  const [open, setOpen] = useState(false);
  const volume = useMemo(() => weeklyVolume(sessions), [sessions]);
  const low = volume.filter((v) => v.status === "low" && v.range[0] > 0);
  const top = Math.max(24, ...volume.map((v) => v.sets));
  const bars = (list = volume) => (
    <div className="vol-list" data-testid="weekly-sets">
      {list.map((v) => (
        <div className="vol-row" key={v.id}>
          <span className="vol-name">{t(v.label)}</span>
          <span className="vol-track" aria-hidden>
            <span className="vol-range" style={{ left: `${(v.range[0] / top) * 100}%`, width: `${((v.range[1] - v.range[0]) / top) * 100}%` }} />
            <span className={`vol-fill vol-${v.status}`} style={{ width: `${Math.min(100, (v.sets / top) * 100)}%` }} />
          </span>
          <span className="vol-num tabular" aria-label={t("{n} sets, aim for {lo}–{hi}", { n: v.sets, lo: v.range[0], hi: v.range[1] })}>
            {v.sets}
          </span>
        </div>
      ))}
    </div>
  );
  return (
    <>
      <button className="card pressable" style={{ marginTop: 12, width: "100%", textAlign: "left", display: "block" }} onClick={() => setOpen(true)} data-testid="weekly-sets-card">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="icon-tile" style={{ background: "var(--indigo)" }}>
            <BarChart3 size={18} />
          </div>
          <div className="row-main">
            <div className="tile-title">{t("Sets this week")}</div>
            <div className="row-sub" style={{ whiteSpace: "normal" }}>
              {low.length ? t("Short of sets: {list}", { list: low.slice(0, 3).map((v) => t(v.label).toLowerCase()).join(", ") }) : t("Every muscle has enough sets")}
            </div>
          </div>
          <ChevronRight size={16} className="chev" aria-hidden />
        </div>
        {bars(volume.slice(0, 6))}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Sets this week")}>
        <p className="footnote" style={{ marginTop: 0 }}>
          {t("Hard sets in the last 7 days. The shaded band is where most people grow: fewer may stall, more is hard to recover from. Helper muscles count half.")}
        </p>
        {bars()}
        <div className="bh-legend">
          <span>
            <i className="bh-swatch vol-low" /> {t("Too few")}
          </span>
          <span>
            <i className="bh-swatch vol-good" /> {t("In range")}
          </span>
          <span>
            <i className="bh-swatch vol-high" /> {t("A lot")}
          </span>
        </div>
      </Sheet>
    </>
  );
}

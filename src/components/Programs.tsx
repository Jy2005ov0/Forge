import { fmtW, fromUnit, liftUnit, wNum } from "../lib/units";
import { useMemo, useState } from "react";
import { BookOpen, ChevronRight, Layers, LogIn, Square } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { exName, useExerciseNames } from "../i18n/exercises";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { PROGRAMS, nextWorkout, plateRound, position, programById, startProgram, startingLifts, type Program } from "../lib/programs";
import { blockOver, blockRir, blockWeek, clampAdjust, clampLoad, feedbackDelta, feedbackLoad, isDeload, type Joints, type Pump, type Soreness } from "../lib/block";
import { personalRecords } from "../lib/records";
import { confirmDialog } from "../lib/platform";
import { actions, getState, useStore, useTodayKey } from "../lib/store";
import type { SessionExercise } from "../lib/types";
import { ExerciseThumb } from "./ExercisePicture";
import { NumberInput, Segmented, Sheet, haptic, showToast } from "./ui";

/** A sensible first weight: about 70% of the best estimated single, or an empty bar. */
function firstWeight(name: string, kind: "linear" | "pct") {
  const id = EXERCISE_BY_NAME.get(name)?.id ?? name;
  const best = personalRecords(getState().sessions).find((b) => b.exerciseId === id || b.name === name);
  if (best) return kind === "pct" ? Math.round(best.e1rm) : plateRound(best.e1rm * 0.7);
  if (kind === "pct") return 0;
  return /deadlift/i.test(name) ? 40 : /row|clean/i.test(name) ? 30 : 20;
}

/** Plan tab: follow a program, and run a training block. */
export function ProgramsSection() {
  useLanguage();
  useExerciseNames();
  const program = useStore((s) => s.program);
  const block = useStore((s) => s.block);
  const today = useTodayKey();
  const [library, setLibrary] = useState(false);
  const [picked, setPicked] = useState<Program | null>(null);
  const [blockSheet, setBlockSheet] = useState(false);
  const active = program ? programById(program.id) : undefined;
  const pos = active && program ? position(active, program.done) : null;
  const week = block ? blockWeek(block, today) : 0;
  return (
    <>
      <div className="section-header">{t("Programs & blocks")}</div>
      <div className="forge-pair">
        <button className="card pressable forge-pair-card" onClick={() => setLibrary(true)} data-testid="program-card" data-tour="programs">
          <div className="icon-tile" style={{ background: "var(--accent-fill)" }}>
            <BookOpen size={18} />
          </div>
          <div className="tile-title">{active ? t(active.name) : t("Programs")}</div>
          <div className="row-sub" style={{ whiteSpace: "normal" }}>
            {active && pos ? t("Next: {day} · workout {n}", { day: t(active.rotation[pos.day].title), n: program!.done + 1 }) : t("StrongLifts, 5/3/1, PHUL and more")}
          </div>
        </button>
        <button className="card pressable forge-pair-card" onClick={() => setBlockSheet(true)} data-testid="block-card" data-tour="block">
          <div className="icon-tile" style={{ background: "var(--indigo)" }}>
            <Layers size={18} />
          </div>
          <div className="tile-title">{t("Training block")}</div>
          <div className="row-sub" style={{ whiteSpace: "normal" }}>
            {block ? (blockOver(block, today) ? t("Finished · start another") : isDeload(block, week) ? t("Week {w} of {n} · deload", { w: week, n: block.weeks }) : week === 2 ? t("Week {w} of {n} · +1 set a lift", { w: week, n: block.weeks }) : t("Week {w} of {n} · +{s} sets a lift", { w: week, n: block.weeks, s: Math.min(week - 1, 3) })) : t("4–6 weeks of more sets, then a deload")}
          </div>
        </button>
      </div>

      <Sheet open={library} onClose={() => setLibrary(false)} title={t("Programs")}>
        {active && pos && (
          <>
            <div className="section-header" style={{ marginTop: 0 }}>
              {t("Following")}
            </div>
            <div className="group">
              <div className="row">
                <div className="row-main">
                  <div className="row-title">{t(active.name)}</div>
                  <div className="row-sub">
                    {t("{n} workouts done", { n: program!.done })}
                    {active.cycle ? ` · ${t("week {w} of the cycle", { w: pos.week })}` : ""}
                  </div>
                </div>
                <button
                  className="btn small secondary"
                  onClick={async () => {
                    if (!(await confirmDialog(t("Stop following {name}?", { name: active.name }), t("Your workouts stay in your history."), t("Stop")))) return;
                    actions.setProgram(null);
                    showToast(t("Stopped {name}", { name: active.name }));
                  }}
                >
                  <Square size={14} /> {t("Stop")}
                </button>
              </div>
            </div>
          </>
        )}
        <p className="footnote" style={{ marginTop: active ? 14 : 0 }}>
          {t("Proven programs from well-known coaches. Forge sets every weight and moves them on after each workout. A program replaces your plan's days on Train while you follow it.")}
        </p>
        <div className="group" data-testid="program-list">
          {PROGRAMS.map((p) => (
            <button key={p.id} className="row" onClick={() => setPicked(p)}>
              <div className="row-main">
                <div className="row-title">{t(p.name)}</div>
                <div className="row-sub" style={{ whiteSpace: "normal" }}>
                  {t(p.level)} · {t("{n} days a week", { n: p.days })} · {t(p.goal)}
                </div>
              </div>
              <ChevronRight size={16} className="chev" />
            </button>
          ))}
        </div>
      </Sheet>

      <ProgramDetail
        program={picked}
        onClose={() => setPicked(null)}
        onStarted={() => {
          setPicked(null);
          setLibrary(false);
        }}
      />
      <BlockSheet open={blockSheet} onClose={() => setBlockSheet(false)} />
    </>
  );
}

function ProgramDetail({ program: p, onClose, onStarted }: { program: Program | null; onClose: () => void; onStarted: () => void }) {
  useLanguage();
  const today = useTodayKey();
  const lifts = useMemo(() => (p ? startingLifts(p) : []), [p]);
  const [given, setGiven] = useState<Record<string, number>>({});
  const value = (key: string, name: string, kind: "linear" | "pct") => given[key] ?? firstWeight(name, kind);
  return (
    <Sheet open={!!p} onClose={onClose} title={p ? t(p.name) : ""}>
      {p && (
        <>
          <p className="footnote" style={{ marginTop: 0 }}>
            {t(p.about)}
          </p>
          <div className="program-facts">
            <span>{t(p.level)}</span>
            <span>{t("{n} days a week", { n: p.days })}</span>
            <span>{t("about {n} weeks", { n: p.weeks })}</span>
          </div>
          {p.rotation
            .filter((d, i) => p.rotation.findIndex((x) => x.title === d.title) === i)
            .map((d) => (
              <div key={d.title}>
                <div className="section-header">{t(d.title)}</div>
                <div className="group">
                  {d.lifts.map((l, i) => (
                    <div className="row" key={i}>
                      <ExerciseThumb name={l.name} size={36} />
                      <div className="row-main">
                        <div className="row-title" style={{ whiteSpace: "normal" }}>
                          {exName(l.name)}
                        </div>
                        <div className="row-sub" style={{ whiteSpace: "normal" }}>{l.note ? t(l.note[0], l.note[1]) : l.kind === "pct" ? (l.sets === 3 ? t("5s, 3s, 5/3/1, deload") : t("{sets} × {reps} at 50%", { sets: l.sets, reps: l.reps })) : t("{sets} × {reps}", { sets: l.sets, reps: l.reps })}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          {lifts.length > 0 && (
            <>
              <div className="section-header">{lifts.some((l) => l.kind === "pct") ? t("Your best single (1 rep)") : t("Starting weights")}</div>
              <div className="group">
                {lifts.map((l) => (
                  <div className="field" key={l.key}>
                    <label htmlFor={`start-${l.key}`}>{l.key === l.name ? exName(l.name) : `${exName(l.name)} (${t(l.key.split(" ")[0])})`}</label>
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <NumberInput
                        id={`start-${l.key}`}
                        className="num-input"
                        style={{ width: 84 }}
                        value={wNum(value(l.key, l.name, l.kind))}
                        max={1100}
                        emptyValue={0}
                        onChange={(v) => setGiven((g) => ({ ...g, [l.key]: fromUnit(v) }))}
                      />
                      {liftUnit()}
                    </span>
                  </div>
                ))}
              </div>
              <p className="footnote">{lifts.some((l) => l.kind === "pct") ? t("Your training max is 90% of this, so the first weeks feel manageable.") : t("Start lighter than you think: easy first weeks build momentum. Filled in from your records where Forge has them.")}</p>
            </>
          )}
          <button
            className="btn"
            style={{ marginTop: 12 }}
            data-testid="start-program"
            onClick={() => {
              const all = Object.fromEntries(lifts.map((l) => [l.key, value(l.key, l.name, l.kind)]));
              actions.setProgram(startProgram(p, all, today));
              haptic("success");
              showToast(t("Following {name} · first workout on Train", { name: t(p.name) }));
              onStarted();
            }}
          >
            {t("Start {name}", { name: t(p.name) })}
          </button>
        </>
      )}
    </Sheet>
  );
}

function BlockSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  const block = useStore((s) => s.block);
  const today = useTodayKey();
  const [weeks, setWeeks] = useState<"4" | "5" | "6">("5");
  const week = block ? blockWeek(block, today) : 0;
  return (
    <Sheet open={open} onClose={onClose} title={t("Training block")}>
      <p className="footnote" style={{ marginTop: 0 }}>
        {t("A block adds one set to each lift every week (up to three) and asks for harder sets: 3 reps left in the tank in week 1, down to the last good rep before the deload. The last week is a deload: half the sets and 10% less weight. After each workout, three quick questions fine-tune that day's sets and weights.")}
      </p>
      {block && !blockOver(block, today) ? (
        <>
          <div className="block-weeks" data-testid="block-weeks">
            {Array.from({ length: block.weeks }, (_, i) => (
              <span key={i} className={`block-week${i + 1 === week ? " now" : ""}${i + 1 < week ? " past" : ""}${i + 1 === block.weeks ? " deload" : ""}`}>
                {i + 1 === block.weeks ? t("Deload") : t("Wk {n}", { n: i + 1 })}
              </span>
            ))}
          </div>
          <p className="row-sub" style={{ whiteSpace: "normal" }}>
            {isDeload(block, week) ? t("Deload week: lighter and fewer sets. Let your body catch up.") : blockWeekText(week, block.weeks)}
          </p>
          <button
            className="btn secondary"
            style={{ marginTop: 12 }}
            onClick={() => {
              actions.setBlock(null);
              showToast(t("Block ended"));
              onClose();
            }}
          >
            {t("End block")}
          </button>
        </>
      ) : (
        <>
          <div className="section-header">{t("Length")}</div>
          <Segmented ariaLabel={t("Length")} value={weeks} onChange={setWeeks} options={(["4", "5", "6"] as const).map((w) => ({ value: w, label: t("{n} weeks", { n: w }) }))} />
          <button
            className="btn"
            style={{ marginTop: 16 }}
            data-testid="start-block"
            onClick={() => {
              actions.setBlock({ start: today, weeks: Number(weeks) as 4 | 5 | 6, adjust: {} });
              haptic("success");
              showToast(t("Block started · week 1 of {n}", { n: weeks }));
              onClose();
            }}
          >
            {block ? t("Start another block") : t("Start a block")}
          </button>
        </>
      )}
    </Sheet>
  );
}

/** Train tab: the program's next workout, ready to clock in. */
export function ProgramTodayCard({ onStart }: { onStart: (title: string, exercises: SessionExercise[], programId: string) => void }) {
  useLanguage();
  useExerciseNames();
  const program = useStore((s) => s.program);
  const p = program ? programById(program.id) : undefined;
  if (!p || !program) return null;
  const next = nextWorkout(p, program);
  return (
    <div className="card" style={{ marginTop: 12 }} data-testid="program-today" data-tour="todays-plan">
      <div className="heat-kicker">
        {t(p.name)}
        {p.cycle ? ` · ${t("week {w}", { w: next.week })}` : ""}
      </div>
      <div className="heat-title">{t(next.title)}</div>
      <div className="program-lifts">
        {next.exercises.map((e) => {
          const sets = e.sets ?? [];
          const kg = Math.max(...sets.map((x) => x.weightKg));
          return (
            <div key={e.id} className="program-lift">
              <span className="row-main">{exName(e.name)}</span>
              <span className="muted tabular">
                {sets.length} × {e.targetReps}
                {kg > 0 ? ` · ${fmtW(kg)}` : ""}
              </span>
            </div>
          );
        })}
      </div>
      <button className="btn" style={{ marginTop: 12 }} onClick={() => onStart(`${t(p.name)} · ${t(next.title)}`, next.exercises, p.id)}>
        <LogIn size={18} /> {t("Start {title}", { title: t(next.title) })}
      </button>
    </div>
  );
}

/** After a planned workout in a block: how it went, to tune that day's sets. */
export function BlockFeedbackSheet({ day, onClose }: { day: { template: string; title: string } | null; onClose: () => void }) {
  useLanguage();
  const [pump, setPump] = useState<Pump>("good");
  const [sore, setSore] = useState<Soreness>("some");
  const [joints, setJoints] = useState<Joints>("fine");
  return (
    <Sheet open={!!day} onClose={onClose} title={t("How did it go?")}>
      <p className="footnote" style={{ marginTop: 0 }}>
        {t("Three taps tune {day}'s sets and weights for the rest of your block.", { day: day?.title ?? "" })}
      </p>
      <div className="section-header">{t("Pump")}</div>
      <Segmented ariaLabel={t("Pump")} value={pump} onChange={setPump} options={[{ value: "low", label: t("Barely") }, { value: "good", label: t("Good") }, { value: "great", label: t("Huge") }]} />
      <div className="section-header">{t("Still sore from last time?")}</div>
      <Segmented ariaLabel={t("Still sore from last time?")} value={sore} onChange={setSore} options={[{ value: "none", label: t("Not at all") }, { value: "some", label: t("A bit") }, { value: "very", label: t("Very") }]} />
      <div className="section-header">{t("Joints")}</div>
      <Segmented ariaLabel={t("Joints")} value={joints} onChange={setJoints} options={[{ value: "fine", label: t("Fine") }, { value: "achy", label: t("Achy") }, { value: "painful", label: t("Painful") }]} />
      <button
        className="btn"
        style={{ marginTop: 16 }}
        onClick={() => {
          const b = getState().block;
          if (b && day) {
            const delta = feedbackDelta(pump, sore, joints);
            const load = feedbackLoad(pump, sore, joints);
            const before = b.load?.[day.template] ?? 0;
            const after = clampLoad(before + load);
            actions.setBlock({
              ...b,
              adjust: { ...b.adjust, [day.template]: clampAdjust((b.adjust[day.template] ?? 0) + delta) },
              load: { ...b.load, [day.template]: after },
            });
            const sets = delta > 0 ? t("One more set per lift next time") : delta < 0 ? t("One set fewer per lift next time") : t("Same sets next time");
            const kg = after > before ? t("a little heavier") : after < before ? t("a little lighter") : "";
            showToast(kg ? `${sets} · ${kg}` : sets);
          }
          onClose();
        }}
      >
        {t("Save")}
      </button>
    </Sheet>
  );
}

/** "Week 2: 1 extra set on every lift. Stop each set with 2 reps left." with the right singulars. */
function blockWeekText(week: number, weeks: number) {
  const s = Math.min(week - 1, 3);
  const r = blockRir(week, weeks);
  const sets = s === 0 ? t("Week {w}: your usual sets.", { w: week }) : s === 1 ? t("Week {w}: 1 extra set on every lift.", { w: week }) : t("Week {w}: {s} extra sets on every lift.", { w: week, s });
  const rir = r === 0 ? t("Take each set to the last good rep.") : r === 1 ? t("Stop each set with 1 rep left.") : t("Stop each set with {r} reps left.", { r });
  return `${sets} ${rir}`;
}

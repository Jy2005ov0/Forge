import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Calculator, Flame, NotebookPen, Repeat, Search, Trash2 } from "lucide-react";
import { t, tIn, useLanguage } from "../i18n";
import { exLabel, exName, useExerciseNames } from "../i18n/exercises";
import { EXERCISES } from "../data/exercises";
import { MUSCLE_GROUPS, allowed, exerciseByName, groupOf, poolFor } from "../data/exercisePools";
import { actions, useStore } from "../lib/store";
import { fmtW } from "../lib/units";
import type { SessionExercise, WorkoutSession } from "../lib/types";
import { ExerciseThumb } from "./ExercisePicture";
import { Sheet, haptic } from "./ui";

/** The heaviest set you did last time on an exercise, for the swap list ("you did 50 kg × 8"). */
function lastBest(sessions: WorkoutSession[], name: string) {
  for (const s of sessions) {
    if (!s.endedAt) continue;
    const sets = s.exercises.filter((e) => e.name === name).flatMap((e) => (e.sets ?? []).filter((x) => x.done && !x.warmup));
    if (sets.length) return sets.reduce((a, b) => (b.weightKg > a.weightKg ? b : a));
  }
  return null;
}

export interface ExerciseMenuItems {
  warmups?: number;
  plates?: boolean;
  canUp: boolean;
  canDown: boolean;
}

/** The ⋯ menu of an exercise in a workout: swap, note, warm-up, plates, move and remove, in one place. */
export function ExerciseMenu({
  exercise,
  items,
  onClose,
  onSwap,
  onNote,
  onWarmup,
  onPlates,
  onMove,
  onRemove,
}: {
  exercise: SessionExercise | null;
  items: ExerciseMenuItems;
  onClose: () => void;
  onSwap: () => void;
  onNote: () => void;
  onWarmup: () => void;
  onPlates: () => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  useLanguage();
  useExerciseNames();
  const notes = useStore((s) => s.exerciseNotes ?? {});
  const hasNote = !!(exercise && notes[exercise.exerciseId]);
  const row = (icon: React.ReactNode, label: string, run: () => void, cls = "") => (
    <button className={`row ${cls}`} onClick={run}>
      <span className="ex-menu-icon" aria-hidden>
        {icon}
      </span>
      <span className="row-main row-title">{label}</span>
    </button>
  );
  return (
    <Sheet open={!!exercise} onClose={onClose} title={exercise ? exName(exercise.name) : ""}>
      {exercise && (
        <div className="group" data-testid="exercise-menu">
          {exercise.kind === "strength" && row(<Repeat size={18} />, t("Swap exercise"), onSwap)}
          {row(<NotebookPen size={18} />, hasNote ? t("Edit note") : t("Add a note"), onNote)}
          {!!items.warmups && row(<Flame size={18} />, t("Add {n} warm-up sets", { n: items.warmups }), onWarmup)}
          {items.plates && row(<Calculator size={18} />, t("Plate calculator"), onPlates)}
          {items.canUp && row(<ArrowUp size={18} />, t("Move up"), () => onMove(-1))}
          {items.canDown && row(<ArrowDown size={18} />, t("Move down"), () => onMove(1))}
          {row(<Trash2 size={18} />, t("Remove"), onRemove, "danger")}
        </div>
      )}
    </Sheet>
  );
}

/** Your note on an exercise: shown on its card in every workout. */
export function ExerciseNoteSheet({ exercise, onClose }: { exercise: SessionExercise | null; onClose: () => void }) {
  useLanguage();
  const notes = useStore((s) => s.exerciseNotes ?? {});
  const [text, setText] = useState<string | null>(null);
  const value = text ?? (exercise ? (notes[exercise.exerciseId] ?? "") : "");
  const close = () => {
    setText(null);
    onClose();
  };
  return (
    <Sheet open={!!exercise} onClose={close} title={t("Note")}>
      {exercise && (
        <>
          <p className="footnote" style={{ marginTop: 0, marginBottom: 12 }}>
            {t("Shown on {name} every time you do it: seat height, grip, what to watch out for.", { name: exName(exercise.name) })}
          </p>
          <textarea
            className="note-input"
            aria-label={t("Note")}
            rows={3}
            maxLength={200}
            value={value}
            placeholder={t("e.g. Seat on 4, grip just outside shoulders")}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            className="btn"
            style={{ marginTop: 12 }}
            onClick={() => {
              actions.setExerciseNote(exercise.exerciseId, value);
              haptic("success");
              close();
            }}
          >
            {t("Save note")}
          </button>
          {!!notes[exercise.exerciseId] && (
            <button
              className="btn secondary"
              style={{ marginTop: 8 }}
              onClick={() => {
                actions.setExerciseNote(exercise.exerciseId, "");
                close();
              }}
            >
              {t("Delete note")}
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}

/** Machine taken? Other moves for the same muscles, with your equipment; the sets still to do carry over. */
export function WorkoutSwapSheet({ exercise, inWorkout = [], onClose, onPick }: { exercise: SessionExercise | null; inWorkout?: string[]; onClose: () => void; onPick: (name: string) => void }) {
  useLanguage();
  useExerciseNames();
  const equipment = useStore((s) => s.profile.equipment) ?? "gym";
  const sessions = useStore((s) => s.sessions);
  const mine = useStore((s) => s.customExercises);
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const group = exercise ? groupOf(exercise.name) : null;
  const list = useMemo(() => {
    if (!exercise) return [];
    const needle = q.trim().toLowerCase();
    const names = group && !needle ? poolFor(group).map((e) => e.name) : EXERCISES.filter((e) => e.kind === "strength").map((e) => e.name);
    return names.filter((n) => {
      // Not the same move, and not one already in today's workout.
      if (n === exercise.name || inWorkout.includes(n)) return false;
      const ex = exerciseByName(n);
      if (!ex || !allowed(equipment, ex)) return false;
      return !needle || n.toLowerCase().includes(needle) || exName(n).toLowerCase().includes(needle);
    });
  }, [exercise, group, q, equipment, mine, inWorkout]);
  const shown = all || q.trim() ? list.slice(0, 60) : list.slice(0, 3);
  const close = () => {
    setQ("");
    setAll(false);
    onClose();
  };
  const groupLabel = MUSCLE_GROUPS.find((g) => g.id === group)?.label;
  return (
    <Sheet open={!!exercise} onClose={close} title={exercise ? t("Swap {name}", { name: exName(exercise.name) }) : ""}>
      {exercise && (
        <>
          <p className="footnote" style={{ marginTop: 0 }}>
            {groupLabel ? t("Same muscles: {group}. The sets you haven't done move to the new exercise.", { group: tIn("muscle", groupLabel).toLowerCase() }) : t("The sets you haven't done move to the new exercise.")}
          </p>
          {(all || q || !group) && (
            <div className="search" style={{ marginBottom: 10 }}>
              <Search size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search exercises")} aria-label={t("Search exercises")} />
            </div>
          )}
          <div className="group" data-testid="workout-swap-list">
            {shown.map((n) => {
              const ex = exerciseByName(n);
              const last = lastBest(sessions, n);
              return (
                <button
                  key={n}
                  className="row"
                  onClick={() => {
                    onPick(n);
                    haptic("success");
                    close();
                  }}
                >
                  <ExerciseThumb name={n} size={40} />
                  <div className="row-main">
                    <div className="row-title">{exName(n)}</div>
                    <div className="row-sub">
                      {exLabel(ex?.equipment)}
                      {last ? ` · ${t("last time {w} × {reps}", { w: last.weightKg > 0 ? fmtW(last.weightKg) : t("bodyweight"), reps: last.reps })}` : ""}
                    </div>
                  </div>
                  <span className="swap-go">{t("Swap")}</span>
                </button>
              );
            })}
            {!shown.length && <p className="footnote" style={{ padding: "0 14px" }}>{t("No matches. Try another word.")}</p>}
          </div>
          {!all && !q && group && list.length > 3 && (
            <button className="link tap-link" style={{ marginTop: 10 }} onClick={() => setAll(true)}>
              {t("Search all exercises")}
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}

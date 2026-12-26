import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { t, tIn, useLanguage } from "../i18n";
import { exLabel } from "../i18n/exercises";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { MUSCLE_GROUPS, type MuscleGroup } from "../data/exercisePools";
import { kcalFor } from "../lib/fitness";
import { round } from "../lib/nutrition";
import { actions, uid, useStore } from "../lib/store";
import type { Exercise } from "../lib/types";
import { Segmented, Sheet, haptic, showToast, useResetOnOpen } from "./ui";
import { MediaField, commitMedia, type MediaStart, type PendingMedia } from "./ExerciseMedia";
import { MOVE, type MoveId } from "../lib/poseRecog";
import { exName } from "../i18n/exercises";

type Target = MuscleGroup | "full";

/** The library's main muscle and category for each group, so a new exercise is found and planned like the rest. */
const TARGET: Record<Target, { muscle: string; category: string; big: boolean }> = {
  chest: { muscle: "Chest", category: "Chest", big: true },
  back: { muscle: "Lats", category: "Back", big: true },
  shoulders: { muscle: "Shoulders", category: "Shoulders", big: false },
  biceps: { muscle: "Biceps", category: "Arms", big: false },
  triceps: { muscle: "Triceps", category: "Arms", big: false },
  quads: { muscle: "Quadriceps", category: "Legs", big: true },
  hamstrings: { muscle: "Hamstrings", category: "Legs", big: true },
  glutes: { muscle: "Glutes", category: "Legs", big: true },
  calves: { muscle: "Calves", category: "Legs", big: false },
  core: { muscle: "Abdominals", category: "Core", big: false },
  forearms: { muscle: "Forearms", category: "Arms", big: false },
  full: { muscle: "Full body", category: "Full Body", big: true },
};

export const MY_EQUIPMENT = ["Barbell", "Dumbbell", "Machine", "Cable", "Kettlebell", "Bodyweight", "Resistance band", "Equipment"] as const;

/** Cardio effort → MET (Compendium: light ≈ 4, moderate ≈ 7, vigorous ≈ 10). */
const EFFORT = { easy: 4, moderate: 7, hard: 10 } as const;
type Effort = keyof typeof EFFORT;

interface Draft {
  name: string;
  kind: "strength" | "cardio";
  target: Target;
  equipment: string;
  effort: Effort;
  note: string;
}

/** What a recognised move fills in on the form. */
const FROM_MOVE: Record<MoveId, Partial<Draft>> = {
  squat: { kind: "strength", target: "quads", equipment: "Bodyweight" },
  lunge: { kind: "strength", target: "quads", equipment: "Bodyweight" },
  pushup: { kind: "strength", target: "chest", equipment: "Bodyweight" },
  plank: { kind: "strength", target: "core", equipment: "Bodyweight" },
  situp: { kind: "strength", target: "core", equipment: "Bodyweight" },
  bridge: { kind: "strength", target: "glutes", equipment: "Bodyweight" },
  curl: { kind: "strength", target: "biceps", equipment: "Dumbbell" },
  press: { kind: "strength", target: "shoulders", equipment: "Dumbbell" },
  lateral: { kind: "strength", target: "shoulders", equipment: "Dumbbell" },
  jack: { kind: "cardio", effort: "moderate" },
  deadlift: { kind: "strength", target: "hamstrings", equipment: "Barbell" },
};

/** The library's own exercise for a recognised move, if it has one. */
export const libraryFor = (m: MoveId) => MOVE[m].names.map((n) => EXERCISE_BY_NAME.get(n)).find((e) => e && !e.id.startsWith("my-"));

const blank = (name = ""): Draft => ({ name, kind: "strength", target: "chest", equipment: "Dumbbell", effort: "moderate", note: "" });

function draftOf(e: Exercise): Draft {
  const target = (Object.keys(TARGET) as Target[]).find((k) => TARGET[k].muscle === e.muscles?.[0]) ?? "full";
  const effort = (Object.keys(EFFORT) as Effort[]).reduce((a, b) => (Math.abs(EFFORT[b] - e.met) < Math.abs(EFFORT[a] - e.met) ? b : a));
  return { name: e.name, kind: e.kind, target, equipment: e.equipment ?? "Equipment", effort, note: e.tip ?? "" };
}

/** Build the exercise from the form. Weights burn a little more on big muscles, like the library's own lifts. */
export function exerciseOf(d: Draft, id: string): Exercise {
  const name = d.name.trim().replace(/\s+/g, " ");
  const tip = d.note.trim() || undefined;
  if (d.kind === "cardio") return { id, name, kind: "cardio", category: "Mine", met: EFFORT[d.effort], tip };
  const tg = TARGET[d.target];
  const met = d.equipment === "Bodyweight" ? 3.8 : tg.big ? 5 : 3.5;
  return { id, name, kind: "strength", category: tg.category, met, muscles: [tg.muscle], equipment: d.equipment, tip };
}

/** Create or edit one of your own exercises. */
export function MyExerciseSheet({
  open,
  editing,
  initialName,
  initialGroup,
  start,
  onClose,
  onSaved,
  onUseExisting,
}: {
  open: boolean;
  editing?: Exercise | null;
  initialName?: string;
  /** Start a new exercise on this muscle group (when made from the plan's swap list). */
  initialGroup?: MuscleGroup;
  /** Made from a picture or video (and what the video looked like). */
  start?: MediaStart | null;
  onClose: () => void;
  onSaved?: (ex: Exercise) => void;
  /** Use the library's exercise instead (your picture or video is put on it). */
  onUseExisting?: (ex: Exercise) => void;
}) {
  useLanguage();
  const weight = useStore((s) => s.profile.weightKg);
  const fresh = (): Draft => {
    if (editing) return draftOf(editing);
    const d = { ...blank(initialName?.trim() ?? ""), target: initialGroup ?? ("chest" as Target) };
    if (!start?.guess) return d;
    const label = MOVE[start.guess].label;
    // Its name too, unless the library already uses it (then you name your own version).
    return { ...d, ...FROM_MOVE[start.guess], name: d.name || (EXERCISE_BY_NAME.has(label) ? "" : t(label)) };
  };
  const [d, setD] = useState<Draft>(() => (open ? fresh() : blank()));
  // Filled in as the sheet opens (not in an effect after it shows), so typing straight away
  // can't end up added onto the old name.
  const [media, setMedia] = useState<PendingMedia>(undefined);
  const [mediaBusy, setMediaBusy] = useState(false);
  useResetOnOpen(open, () => {
    setD(fresh());
    setMedia(start?.media);
    setMediaBusy(false);
  });
  const existing = start?.guess ? libraryFor(start.guess) : undefined;
  const useExisting = () => {
    if (!existing || !start) return;
    void commitMedia(existing.id, start.media).then((ok) => {
      if (!ok) showToast(t("Couldn't save the picture or video. Your phone may be out of space."));
    });
    haptic("success");
    onUseExisting?.(existing);
    onClose();
  };
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  const name = d.name.trim().replace(/\s+/g, " ");
  const clash = EXERCISE_BY_NAME.get(name);
  const taken = !!clash && clash.id !== editing?.id;
  const preview = exerciseOf(d, editing?.id ?? "my-new");

  const save = () => {
    if (!name || taken || mediaBusy) return;
    const ex = exerciseOf(d, editing?.id ?? `my-${uid()}`);
    actions.saveCustomExercise(ex);
    if (media !== undefined)
      void commitMedia(ex.id, media).then((ok) => {
        if (!ok) showToast(t("Couldn't save the picture or video. Your phone may be out of space."));
      });
    haptic("success");
    onSaved?.(ex);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={editing ? t("Edit exercise") : t("New exercise")}>
      {start?.guess && (
        <div className="card media-guess" data-testid="media-guess">
          <Sparkles size={18} aria-hidden />
          <div>
            <strong>{t("Looks like: {move}", { move: t(MOVE[start.guess].label) })}</strong>
            <div className="footnote">
              {existing ? t("“{name}” is already in the list. Use it with your video, or make your own below.", { name: exName(existing.name) }) : t("We filled in the details. Check them and save.")}
            </div>
            {existing && (
              <button className="btn small" style={{ marginTop: 8 }} onClick={useExisting}>
                {t("Use {name}", { name: exName(existing.name) })}
              </button>
            )}
          </div>
        </div>
      )}
      {start?.checked && !start.guess && (
        <p className="footnote" data-testid="media-no-guess">
          {t("Couldn't tell which exercise this is. Give it a name and pick the muscle below.")}
        </p>
      )}
      <div className="group">
        <div className="field">
          <label htmlFor="my-ex-name">{t("Name")}</label>
          <input id="my-ex-name" value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder={t("e.g. Landmine press")} maxLength={60} autoComplete="off" />
        </div>
      </div>
      {taken && (
        <p className="footnote" role="alert" style={{ color: "var(--red)" }}>
          {t("“{name}” is already in the library. Search for it, or pick another name.", { name })}
        </p>
      )}

      <div className="section-header">{t("Type")}</div>
      <Segmented
        ariaLabel={t("Type")}
        value={d.kind}
        onChange={(kind) => set({ kind })}
        options={[
          { value: "strength", label: t("Strength") },
          { value: "cardio", label: t("Cardio & Sports") },
        ]}
      />

      {d.kind === "strength" ? (
        <>
          <div className="section-header">{t("Main muscle")}</div>
          <div className="chip-wrap" role="group" aria-label={t("Main muscle")}>
            {[...MUSCLE_GROUPS, { id: "full" as const, label: "Full body" }].map((g) => (
              <button key={g.id} className={`chip${d.target === g.id ? " active" : ""}`} aria-pressed={d.target === g.id} onClick={() => set({ target: g.id })}>
                {tIn("muscle", g.label)}
              </button>
            ))}
          </div>
          <div className="section-header">{t("Equipment")}</div>
          <div className="chip-wrap" role="group" aria-label={t("Equipment")}>
            {MY_EQUIPMENT.map((q) => (
              <button key={q} className={`chip${d.equipment === q ? " active" : ""}`} aria-pressed={d.equipment === q} onClick={() => set({ equipment: q })}>
                {q === "Equipment" ? t("Other") : exLabel(q)}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="section-header">{t("How hard is it?")}</div>
          <Segmented
            ariaLabel={t("How hard is it?")}
            value={d.effort}
            onChange={(effort) => set({ effort })}
            options={[
              { value: "easy", label: t("Easy") },
              { value: "moderate", label: t("Moderate") },
              { value: "hard", label: t("Hard") },
            ]}
          />
        </>
      )}
      <p className="footnote">
        {t("About {kcal} kcal per 30 min for you, worked out like similar exercises.", { kcal: round(kcalFor(preview.met, weight, 30)) })}
      </p>

      <div className="group" style={{ marginTop: 16 }}>
        <div className="field">
          <label htmlFor="my-ex-note">{t("Note")}</label>
          <input id="my-ex-note" value={d.note} onChange={(e) => set({ note: e.target.value })} placeholder={t("Optional, e.g. a form cue")} maxLength={120} autoComplete="off" />
        </div>
      </div>

      <MediaField id={editing?.id} value={media} onChange={setMedia} onBusy={setMediaBusy} />

      <div className="spacer" />
      <button className="btn" disabled={!name || taken || mediaBusy} onClick={save}>
        <Check size={18} /> {editing ? t("Save") : t("Create exercise")}
      </button>
    </Sheet>
  );
}

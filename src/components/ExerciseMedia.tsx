import { useEffect, useRef, useState } from "react";
import { Clapperboard, ImagePlus, Images, Loader2, Play, RefreshCw, Trash2 } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { exName } from "../i18n/exercises";
import { MAX_VIDEO_SECONDS, MediaError, deleteExerciseMedia, readExerciseMedia, saveExerciseMedia, useExerciseMedia, type ExerciseMedia, type MediaUrls } from "../lib/exerciseMedia";
import { confirmDialog } from "../lib/platform";
import { Sheet, haptic, showToast } from "./ui";
import { recogniseVideo } from "../lib/recogniseVideo";
import type { MoveId } from "../lib/poseRecog";
import { ExerciseHero } from "./ExercisePicture";

export function mediaErrorText(err: unknown) {
  const reason = err instanceof MediaError ? err.reason : "save";
  switch (reason) {
    case "type":
      return t("Pick a picture or a video.");
    case "long":
      return t("Videos can be up to {s} seconds. Trim it and try again.", { s: MAX_VIDEO_SECONDS });
    case "big":
      return t("That video is too big (over 100 MB). Try a shorter clip.");
    case "unreadable":
      return t("This phone can't open that file. Try another one.");
    default:
      return t("Couldn't save it. Your phone may be out of space.");
  }
}

/** Your picture or video, large, at the top of an exercise's page. */
export function MediaHero({ media, name }: { media: MediaUrls; name: string }) {
  if (media.kind === "image")
    return (
      <div className="ex-hero ex-hero-mine" data-testid="exercise-media">
        <img src={media.url} alt={t("Your picture of {name}", { name: exName(name) })} />
      </div>
    );
  return (
    <div className="ex-hero ex-hero-mine" data-testid="exercise-media">
      {/* Plays without sound on its own; the controls turn the sound on. */}
      <video src={media.url} poster={media.poster} controls playsInline muted autoPlay loop preload="metadata" aria-label={t("Your video of {name}", { name: exName(name) })} />
    </div>
  );
}

/** A hidden file picker for pictures and videos (on phones it offers the camera and the gallery). */
function useMediaPicker(onFile: (f: File) => void) {
  const input = useRef<HTMLInputElement>(null);
  const el = (
    <input
      ref={input}
      type="file"
      accept="image/*,video/*"
      hidden
      aria-label={t("Picture or video")}
      data-testid="exercise-media-input"
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) onFile(f);
      }}
    />
  );
  return { el, open: () => input.current?.click() };
}

const PHONE_ONLY = () => t("Saved on this phone only. Not uploaded or in backups.");

/** The top of an exercise's page: your picture or video if you added one, with buttons to add, change or remove it. */
export function ExerciseMediaHeader({ id, name, category }: { id: string; name: string; category?: string }) {
  useLanguage();
  const media = useExerciseMedia(id);
  const [original, setOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setOriginal(false);
    setError("");
  }, [id]);
  const picker = useMediaPicker(async (f) => {
    setBusy(true);
    setError("");
    try {
      await saveExerciseMedia(id, await readExerciseMedia(f));
      setOriginal(false);
      haptic("success");
      showToast(t("Saved on this phone"));
    } catch (err) {
      setError(mediaErrorText(err));
    } finally {
      setBusy(false);
    }
  });
  const remove = async () => {
    if (!(await confirmDialog(t("Remove your picture or video?"), t("The exercise stays; only your picture or video is deleted from this phone."), t("Remove")))) return;
    await deleteExerciseMedia(id).catch(() => undefined);
    haptic("light");
  };
  return (
    <>
      {media && !original ? <MediaHero media={media} name={name} /> : <ExerciseHero name={name} category={category} />}
      <div className="btn-row media-actions">
        {media ? (
          <>
            <button className="btn small tinted" onClick={picker.open} disabled={busy}>
              {busy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />} {t("Change")}
            </button>
            <button className="btn small tinted" onClick={remove} disabled={busy}>
              <Trash2 size={15} /> {t("Remove")}
            </button>
            <button className="btn small tinted" onClick={() => setOriginal((o) => !o)} aria-pressed={original}>
              <Images size={15} /> {original ? t("Show yours") : t("Show original")}
            </button>
          </>
        ) : (
          <button className="btn small tinted" onClick={picker.open} disabled={busy}>
            {busy ? <Loader2 size={15} className="spin" /> : <ImagePlus size={15} />} {t("Add picture or video")}
          </button>
        )}
      </div>
      {error && (
        <p className="footnote media-note" role="alert" style={{ color: "var(--red)" }}>
          {error}
        </p>
      )}
      {!media && !error && (
        <p className="footnote media-note">
          {t("Up to {s} seconds of video.", { s: MAX_VIDEO_SECONDS })} {PHONE_ONLY()}
        </p>
      )}
      {picker.el}
    </>
  );
}

/** What the New/Edit exercise form holds: unchanged, removed (null), or a new picture or video. */
export type PendingMedia = ExerciseMedia | null | undefined;

/** Picture or video field for the New/Edit exercise form. Saved when the exercise is. */
export function MediaField({ id, value, onChange, onBusy }: { id?: string; value: PendingMedia; onChange: (m: PendingMedia) => void; onBusy?: (busy: boolean) => void }) {
  useLanguage();
  const saved = useExerciseMedia(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ url: string; video: boolean } | null>(null);
  useEffect(() => {
    if (!value) return setPreview(null);
    const blob = value.poster ?? value.blob;
    const url = URL.createObjectURL(blob);
    setPreview({ url, video: value.kind === "video" });
    return () => URL.revokeObjectURL(url);
  }, [value]);
  const shown = value === undefined ? (saved ? { url: saved.poster ?? saved.url, video: saved.kind === "video" } : null) : preview;
  // The form can't be saved while a picked file is still being got ready, or the save would miss it.
  const working = (b: boolean) => {
    setBusy(b);
    onBusy?.(b);
  };
  const picker = useMediaPicker(async (f) => {
    working(true);
    setError("");
    try {
      onChange(await readExerciseMedia(f));
    } catch (err) {
      setError(mediaErrorText(err));
    } finally {
      working(false);
    }
  });
  return (
    <>
      <div className="section-header">{t("Picture or video")}</div>
      <div className="media-field">
        {shown && (
          <div className="media-thumb" data-testid="media-field-thumb">
            {shown.video && !(value?.poster ?? saved?.poster) ? <video src={shown.url} muted playsInline preload="metadata" /> : <img src={shown.url} alt="" />}
            {shown.video && (
              <span className="media-play" aria-hidden>
                <Play size={14} fill="currentColor" />
              </span>
            )}
          </div>
        )}
        <div className="btn-row" style={{ flexWrap: "wrap", rowGap: 8 }}>
          <button className="btn small tinted" onClick={picker.open} disabled={busy}>
            {busy ? <Loader2 size={15} className="spin" /> : shown ? <RefreshCw size={15} /> : <ImagePlus size={15} />} {shown ? t("Change") : t("Add picture or video")}
          </button>
          {shown && (
            <button className="btn small tinted" onClick={() => onChange(id && saved ? null : undefined)} disabled={busy}>
              <Trash2 size={15} /> {t("Remove")}
            </button>
          )}
        </div>
      </div>
      {error && (
        <p className="footnote" role="alert" style={{ color: "var(--red)" }}>
          {error}
        </p>
      )}
      <p className="footnote">
        {t("Up to {s} seconds of video.", { s: MAX_VIDEO_SECONDS })} {PHONE_ONLY()}
      </p>
      {picker.el}
    </>
  );
}

/** Save what the form holds for this exercise. Returns false if it couldn't be saved (the exercise itself still is). */
export async function commitMedia(id: string, value: PendingMedia) {
  try {
    if (value === null) await deleteExerciseMedia(id);
    else if (value) await saveExerciseMedia(id, value);
    return true;
  } catch {
    return false;
  }
}

export { PHONE_ONLY };

/** What a new exercise starts from: your picture or video, and the move the video looked like (if any). */
export interface MediaStart {
  media: ExerciseMedia;
  guess: MoveId | null;
  /** True when a video was checked (so "couldn't tell" can be said). */
  checked: boolean;
}

/**
 * "Create from picture or video": pick or record one, then (for a video) the phone watches the
 * movement to fill in the form. Returns the button and the sheet that shows the progress.
 */
export function CreateFromMedia({ onReady }: { onReady: (start: MediaStart) => void }) {
  useLanguage();
  const [stage, setStage] = useState<"idle" | "reading" | "watching">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const picker = useMediaPicker(async (f) => {
    setError("");
    setProgress(0);
    setStage("reading");
    let media: ExerciseMedia;
    try {
      media = await readExerciseMedia(f);
    } catch (err) {
      setStage("idle");
      setError(mediaErrorText(err));
      return;
    }
    if (media.kind === "image") {
      setStage("idle");
      return onReady({ media, guess: null, checked: false });
    }
    setStage("watching");
    const ctl = new AbortController();
    abort.current = ctl;
    let guess: MoveId | null = null;
    try {
      guess = await recogniseVideo(media.blob, setProgress, ctl.signal);
    } catch {
      guess = null;
    }
    abort.current = null;
    setStage("idle");
    onReady({ media, guess, checked: !ctl.signal.aborted });
  });
  return (
    <>
      <button className="link tap-link" onClick={picker.open} data-testid="create-from-media">
        <Clapperboard size={16} /> {t("Create from picture or video")}
      </button>
      {error && (
        <p className="footnote" role="alert" style={{ color: "var(--red)" }}>
          {error}
        </p>
      )}
      {picker.el}
      <Sheet open={stage !== "idle"} onClose={() => abort.current?.abort()} title={t("Checking your video")}>
        <div className="media-check" role="status" aria-live="polite">
          <Loader2 size={28} className="spin" />
          <p>{stage === "reading" ? t("Opening it…") : t("Watching the movement to see which exercise it is…")}</p>
          <div className="media-check-bar" aria-hidden>
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p className="footnote">{t("It all happens on your phone.")}</p>
        </div>
        {stage === "watching" && (
          <button className="btn secondary" onClick={() => abort.current?.abort()}>
            {t("Skip, I'll fill it in")}
          </button>
        )}
      </Sheet>
    </>
  );
}

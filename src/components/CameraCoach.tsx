import { useEffect, useRef, useState } from "react";
import { Camera, Check, ChevronRight, Film, ScanEye, SwitchCamera } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { kcalFor } from "../lib/fitness";
import { BONES, detect, loadPose } from "../lib/pose";
import { MOVE, MOVES, features, newCoach, step, type CoachState, type Frame, type MoveId } from "../lib/poseRecog";
import { actions, getState, todayKey, uid } from "../lib/store";
import type { SessionExercise } from "../lib/types";
import { Sheet, haptic, showToast } from "./ui";

interface DoneSet {
  move: MoveId;
  reps: number;
  held: number;
  seconds: number;
  tips: Record<string, number>;
}

/** Train tab tile that opens the camera coach. */
/** A row in Train's "More tools". */
export function CameraCoachRow() {
  useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="row with-icon" onClick={() => setOpen(true)} data-testid="camera-coach">
        <div className="icon-tile" style={{ background: "var(--purple)" }}>
          <ScanEye size={17} />
        </div>
        <div className="row-main">
          <div className="row-title">{t("Camera coach")}</div>
          <div className="row-sub">{t("Counts reps, checks form")}</div>
        </div>
        <ChevronRight size={16} className="chev" />
      </button>
      {open && <CameraCoachSheet onClose={() => setOpen(false)} />}
    </>
  );
}

type Source = { kind: "camera"; facing: "user" | "environment" } | { kind: "file"; url: string };

function CameraCoachSheet({ onClose }: { onClose: () => void }) {
  useLanguage();
  const [lock, setLock] = useState<MoveId | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "running" | "error">("idle");
  const [error, setError] = useState("");
  const [coach, setCoach] = useState<CoachState>(newCoach());
  const [sets, setSets] = useState<DoneSet[]>([]);
  const [summary, setSummary] = useState(false);
  // The camera's real picture shape (width / height), so the box fits it exactly.
  const [aspect, setAspect] = useState(3 / 4);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const coachRef = useRef(coach);
  const setStart = useRef(0);
  const startedAt = useRef(0);

  // Keep a finished set when the move changes by itself.
  const pushSet = (c: CoachState) => {
    if (!c.move || (c.reps === 0 && c.held < 5)) return;
    setSets((list) => [...list, { move: c.move!, reps: c.reps, held: Math.round(c.held), seconds: Math.round((Date.now() - setStart.current) / 1000), tips: c.tips }]);
  };
  /** One frame in: count, and keep the set when the move changes by itself. */
  const feed = (f: Frame | null, aspect = 1) => {
    const prev = coachRef.current;
    const next = step(prev, f ? features(f, aspect) : null, Date.now());
    coachRef.current = next;
    if (prev.move && next.move !== prev.move) {
      pushSet(prev);
      setStart.current = Date.now();
    }
    if (next.reps > prev.reps) haptic("light");
    // Re-render only when something on screen changes, not on every frame.
    const shown = (c: CoachState) => `${c.move}|${c.reps}|${Math.floor(c.held)}|${c.tip}`;
    if (shown(next) !== shown(prev)) setCoach(next);
  };

  // The camera or the chosen video, and the pose model, frame by frame.
  useEffect(() => {
    if (!source) return;
    let stop = false;
    let stream: MediaStream | null = null;
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const v = video.current!;
    setStatus("loading");
    startedAt.current ||= Date.now();
    setStart.current = Date.now();

    // Tests feed landmark frames instead of a camera.
    const fake = (globalThis as { __forgePoseFrames?: Frame[] }).__forgePoseFrames;
    if (fake) {
      setStatus("running");
      let i = 0;
      const id = setInterval(() => {
        if (i >= fake.length) return clearInterval(id);
        const f = fake[i++];
        feed(f);
        draw(f);
      }, 33);
      return () => clearInterval(id);
    }

    (async () => {
      try {
        if (source.kind === "camera") {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: source.facing, width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
          v.srcObject = stream;
        } else {
          v.srcObject = null;
          v.src = source.url;
          v.loop = false;
        }
        const fit = () => v.videoWidth && v.videoHeight && setAspect(v.videoWidth / v.videoHeight);
        v.addEventListener("loadedmetadata", fit);
        v.addEventListener("resize", fit);
        await v.play();
        fit();
        // Let the picture show before the model starts loading (that takes a moment).
        await new Promise((r) => setTimeout(r, 50));
        const model = await loadPose();
        if (stop) return;
        setStatus("running");
        let lastTime = -1;
        let cost = 30;
        // Detect at most ~15 times a second, and less on slow phones, so the screen and
        // buttons always stay responsive: the phone gets at least as long idle as detecting.
        const tick = () => {
          if (stop) return;
          if (v.readyState >= 2 && v.currentTime !== lastTime) {
            lastTime = v.currentTime;
            const t0 = performance.now();
            const f = detect(model, v, t0);
            cost = cost * 0.7 + (performance.now() - t0) * 0.3;
            feed(f, v.videoWidth / (v.videoHeight || 1));
            draw(f);
          }
          if (source.kind === "file" && v.ended) return;
          timer = setTimeout(() => (raf = requestAnimationFrame(tick)), Math.max(66, cost * 1.2));
        };
        raf = requestAnimationFrame(tick);
      } catch (e) {
        if (stop) return;
        setStatus("error");
        const msg = (e as Error).name === "NotAllowedError" ? t("Camera access was refused. Allow it in your phone's settings for Forge.") : (e as Error).message;
        setError(msg);
      }
    })();
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
      v.pause();
    };
  }, [source]); // eslint-disable-line react-hooks/exhaustive-deps

  const draw = (f: Frame | null) => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const w = c.clientWidth * 2;
    const h = c.clientHeight * 2;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    ctx.clearRect(0, 0, w, h);
    if (!f) return;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(198,255,61,0.9)";
    for (const [a, b] of BONES) {
      if ((f[a].visibility ?? 1) < 0.4 || (f[b].visibility ?? 1) < 0.4) continue;
      ctx.beginPath();
      ctx.moveTo(f[a].x * w, f[a].y * h);
      ctx.lineTo(f[b].x * w, f[b].y * h);
      ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
      if ((f[i].visibility ?? 1) < 0.4) continue;
      ctx.beginPath();
      ctx.arc(f[i].x * w, f[i].y * h, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const begin = (s: Source) => {
    coachRef.current = newCoach(lock);
    setCoach(coachRef.current);
    setSource(s);
  };
  const finish = () => {
    pushSet(coachRef.current);
    setSource(null);
    setStatus("idle");
    setSummary(true);
  };
  const save = () => {
    const weight = getState().profile.weightKg;
    const minutes = Math.max(1, Math.round((Date.now() - startedAt.current) / 60000));
    const byMove = new Map<MoveId, DoneSet[]>();
    for (const s of sets) byMove.set(s.move, [...(byMove.get(s.move) ?? []), s]);
    const exercises: SessionExercise[] = [...byMove.entries()].map(([move, list]) => {
      const m = MOVE[move];
      const ex = m.names.map((n) => EXERCISE_BY_NAME.get(n)).find(Boolean);
      const name = ex?.name ?? m.label;
      if (m.hold || move === "jack" || ex?.kind === "cardio")
        return { id: uid(), exerciseId: ex?.id ?? move, name, kind: "cardio", met: ex?.met ?? 4, minutes: Math.max(1, Math.round(list.reduce((a, s) => a + (m.hold ? s.held : s.seconds), 0) / 60)) };
      return { id: uid(), exerciseId: ex?.id ?? move, name, kind: "strength", met: ex?.met ?? 4, sets: list.map((s) => ({ reps: s.reps, weightKg: 0, done: true })) };
    });
    if (!exercises.length) return onClose();
    const active = getState().activeSessionId;
    if (active) {
      actions.updateSession(active, (w) => ({ ...w, exercises: [...w.exercises, ...exercises] }));
      showToast(t("Added to your workout"));
    } else {
      const kcal = Math.round(exercises.reduce((a, e) => a + kcalFor(e.met, weight, e.minutes ?? (e.sets?.length ?? 1) * 1.5), 0));
      actions.addSession({ id: uid(), date: todayKey(), title: t("Camera workout"), startedAt: startedAt.current, endedAt: Date.now(), exercises, kcal: Math.max(kcal, Math.round(kcalFor(4, weight, minutes))) });
      showToast(exercises.length === 1 ? t("Saved · 1 exercise") : t("Saved · {n} exercises", { n: exercises.length }));
    }
    onClose();
  };

  const m = coach.move ? MOVE[coach.move] : null;
  const live = status === "running" || status === "loading";
  return (
    <Sheet open onClose={() => (live ? finish() : onClose())} title={t("Camera coach")} full={!!source}>
      {summary ? (
        <div data-testid="coach-summary">
          {sets.length === 0 ? (
            <p className="footnote" style={{ marginTop: 0 }}>
              {t("No reps were counted. Stand so your whole body is in the picture, side-on for squats and push-ups.")}
            </p>
          ) : (
            <div className="group">
              {sets.map((s, i) => (
                <div className="row" key={i}>
                  <div className="row-main">
                    <div className="row-title">{t(MOVE[s.move].label)}</div>
                    <div className="row-sub" style={{ whiteSpace: "normal" }}>
                      {Object.keys(s.tips).length ? Object.keys(s.tips).map((k) => t(k)).join(" ") : t("Good form")}
                    </div>
                  </div>
                  <span className="row-value tabular">{MOVE[s.move].hold ? `${s.held} s` : t("{n} reps", { n: s.reps })}</span>
                </div>
              ))}
            </div>
          )}
          <button className="btn" style={{ marginTop: 14 }} onClick={save} disabled={!sets.length} data-testid="coach-save">
            <Check size={18} /> {getState().activeSessionId ? t("Add to my workout") : t("Save workout")}
          </button>
          <button className="btn secondary" style={{ marginTop: 10 }} onClick={() => (setSummary(false), setSets([]), (startedAt.current = 0))}>
            {t("Start again")}
          </button>
        </div>
      ) : !source ? (
        <>
          <p className="footnote" style={{ marginTop: 0 }}>
            {t("Prop your phone up so your whole body is in the picture. Forge recognises the exercise, counts your reps and gives form tips. It all happens on your phone; nothing is recorded or uploaded.")}
          </p>
          <div className="section-header">{t("Exercise")}</div>
          <div className="chip-wrap" role="radiogroup" aria-label={t("Exercise")}>
            <button className={`chip ${lock === null ? "active" : ""}`} role="radio" aria-checked={lock === null} onClick={() => setLock(null)}>
              {t("Recognise it")}
            </button>
            {MOVES.map((mv) => (
              <button key={mv.id} className={`chip ${lock === mv.id ? "active" : ""}`} role="radio" aria-checked={lock === mv.id} onClick={() => setLock(mv.id)}>
                {t(mv.label)}
              </button>
            ))}
          </div>
          <button className="btn" style={{ marginTop: 16 }} onClick={() => begin({ kind: "camera", facing: "user" })} data-testid="coach-camera">
            <Camera size={18} /> {t("Use the camera")}
          </button>
          <button className="btn secondary" style={{ marginTop: 10 }} onClick={() => fileInput.current?.click()} data-testid="coach-video">
            <Film size={18} /> {t("Check a video")}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="video/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) begin({ kind: "file", url: URL.createObjectURL(file) });
              e.target.value = "";
            }}
          />
          <p className="footnote">{t("Works for squats, lunges, push-ups, plank, sit-ups, glute bridges, curls, shoulder presses, lateral raises, jumping jacks and deadlifts.")}</p>
        </>
      ) : (
        <div className="cam-coach" data-testid="coach-running">
          <div className={`coach-stage ${source.kind === "camera" && source.facing === "user" ? "mirror" : ""}`} style={{ "--ar": aspect } as React.CSSProperties}>
            <video ref={video} playsInline muted />
            <canvas ref={canvas} />
            {status === "loading" && <div className="coach-msg">{t("Getting ready…")}</div>}
            {status === "error" && <div className="coach-msg">{error}</div>}
          </div>
          <div className="coach-panel">
            <div className="coach-move" data-testid="coach-move">
              {m ? t(m.label) : t("Start moving: Forge is watching")}
            </div>
            <div className="coach-count tabular" data-testid="coach-count">
              {m?.hold ? `${Math.floor(coach.held)}s` : coach.reps}
            </div>
            <div className={`coach-tip ${coach.tip ? "warn" : ""}`} data-testid="coach-tip" aria-live="polite">
              {coach.tip ? t(coach.tip) : m ? t("Looking good") : t("Whole body in the picture, side-on works best")}
            </div>
            <div className="coach-buttons">
              {source.kind === "camera" && (
                <button className="btn secondary" aria-label={t("Switch camera")} onClick={() => setSource({ kind: "camera", facing: source.facing === "user" ? "environment" : "user" })}>
                  <SwitchCamera size={18} />
                </button>
              )}
              <button className="btn" onClick={finish} data-testid="coach-finish">
                <Check size={18} /> {t("Finish")}
              </button>
            </div>
            {sets.length > 0 && (
              <div className="coach-sets">
                {sets.map((s, i) => (
                  <span key={i} className="chip active">
                    {t(MOVE[s.move].label)} · {MOVE[s.move].hold ? `${s.held}s` : s.reps}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

import { LiveHeart } from "./Devices";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, SkipForward, Square, Timer } from "lucide-react";
import { locale, t, useLanguage } from "../i18n";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { PRESETS, at, phases, totalSeconds, workSeconds, type IntervalSettings } from "../lib/intervals";
import { kcalFor } from "../lib/fitness";
import { beep, speak, unlockSound } from "../lib/sound";
import { actions, getState, todayKey, uid } from "../lib/store";
import { Sheet, Stepper, haptic, showToast, useNow } from "./ui";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

/** Train tab tile that opens the interval timer. */
export function IntervalTile() {
  useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="tile" onClick={() => setOpen(true)} data-testid="interval-timer" data-tour="interval-timer">
        <div className="icon-tile" style={{ background: "var(--pink-fill)" }}>
          <Timer size={18} />
        </div>
        <div>
          <div className="tile-title">{t("Interval timer")}</div>
          <div className="tile-sub">{t("HIIT, Tabata, EMOM")}</div>
        </div>
      </button>
      <IntervalSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function IntervalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  const [s, setS] = useState<IntervalSettings>(PRESETS[0].s);
  const [preset, setPreset] = useState<string>(PRESETS[0].id);
  // Running: when it started (shifted by pauses), or the elapsed seconds while paused.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const running = startedAt !== null;
  const now = useNow(running && pausedAt === null ? 200 : 60_000);
  const list = useMemo(() => phases(s), [s]);
  const elapsed = running ? ((pausedAt ?? now) - startedAt!) / 1000 : 0;
  const pos = at(list, elapsed);
  const lastCue = useRef<string>("");
  const wake = useRef<{ release: () => Promise<void> } | null>(null);

  // Cues: 3-2-1 beeps before each change, a long beep and a spoken word when it changes.
  useEffect(() => {
    if (!running || pausedAt !== null) return;
    const key = `${pos.index}:${pos.left}`;
    if (lastCue.current === key) return;
    const changed = !lastCue.current.startsWith(`${pos.index}:`);
    lastCue.current = key;
    if (pos.done) {
      beep(660, 700);
      speak(t("Done. Great work!"), locale());
      haptic("success");
      finish(true);
      return;
    }
    if (changed && elapsed > 0.3) {
      beep(pos.phase.kind === "work" ? 1046 : 660, 450);
      haptic(pos.phase.kind === "work" ? "medium" : "light");
      speak(pos.phase.kind === "work" ? t("Work") : pos.phase.kind === "rest" ? t("Rest") : t("Get ready"), locale());
    } else if (pos.left <= 3 && pos.left > 0) beep(880, 120);
  });

  const start = () => {
    unlockSound();
    lastCue.current = "";
    setPausedAt(null);
    setStartedAt(Date.now());
    speak(t("Get ready"), locale());
    void (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock
      ?.request("screen")
      .then((w) => (wake.current = w))
      .catch(() => {});
  };
  const stop = () => {
    setStartedAt(null);
    setPausedAt(null);
    void wake.current?.release().catch(() => {});
    wake.current = null;
  };
  // Save what was done as a HIIT workout (at least a minute of work).
  const finish = (all: boolean) => {
    const doneWork = all ? workSeconds(s) : list.slice(0, pos.index).filter((p) => p.kind === "work").reduce((a, p) => a + p.seconds, 0);
    stop();
    if (doneWork < 60) return;
    const ex = EXERCISE_BY_NAME.get("HIIT workout");
    const minutes = Math.max(1, Math.round(elapsed / 60));
    const kcal = Math.round(kcalFor(ex?.met ?? 8, getState().profile.weightKg, doneWork / 60) + kcalFor(3, getState().profile.weightKg, (elapsed - doneWork) / 60));
    actions.addSession({
      id: uid(),
      date: todayKey(),
      title: PRESETS.find((p) => p.id === preset)?.name ?? t("Intervals"),
      startedAt: Date.now() - elapsed * 1000,
      endedAt: Date.now(),
      exercises: [{ id: uid(), exerciseId: ex?.id ?? "hiit", name: ex?.name ?? "HIIT workout", kind: "cardio", met: ex?.met ?? 8, minutes }],
      kcal,
    });
    showToast(t("Saved {min} min of intervals · {kcal} kcal", { min: minutes, kcal }));
  };

  const close = () => {
    if (running) finish(false);
    onClose();
  };
  const kind = pos.phase.kind;
  const frac = running ? 1 - pos.left / pos.phase.seconds : 0;
  return (
    <Sheet open={open} onClose={close} title={t("Interval timer")} full={running}>
      {!running ? (
        <>
          <div className="group" role="radiogroup" aria-label={t("Timer")}>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                className="row"
                role="radio"
                aria-checked={preset === p.id}
                onClick={() => {
                  setPreset(p.id);
                  setS(p.s);
                }}
              >
                <div className="row-main">
                  <div className="row-title">{p.name}</div>
                  <div className="row-sub">{t(p.sub)}</div>
                </div>
                {preset === p.id && (
                  <span className="check-mark" aria-hidden>
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="section-header">{t("Adjust")}</div>
          <div className="group">
            <div className="field">
              <label>{t("Work")}</label>
              <Stepper value={s.work} min={5} max={600} step={5} format={(v) => `${v} s`} onChange={(v) => (setS({ ...s, work: v }), setPreset("custom"))} />
            </div>
            <div className="field">
              <label>{t("Rest")}</label>
              <Stepper value={s.rest} min={0} max={600} step={5} format={(v) => `${v} s`} onChange={(v) => (setS({ ...s, rest: v }), setPreset("custom"))} />
            </div>
            <div className="field">
              <label>{t("Rounds")}</label>
              <Stepper value={s.rounds} min={1} max={60} onChange={(v) => (setS({ ...s, rounds: v }), setPreset("custom"))} />
            </div>
          </div>
          <p className="footnote">{t("Total {time}. Beeps count down the last 3 seconds of each part; turn your sound on.", { time: mmss(totalSeconds(s)) })}</p>
          <button className="btn" onClick={start} data-testid="interval-start">
            <Play size={18} /> {t("Start")}
          </button>
        </>
      ) : (
        <div className={`ivl ivl-${kind}`} data-testid="interval-running">
          <div className="ivl-phase">{kind === "work" ? t("Work") : kind === "rest" ? t("Rest") : t("Get ready")}</div>
          <div className="ivl-ring">
            <svg viewBox="0 0 200 200" aria-hidden>
              <circle cx="100" cy="100" r="88" className="ivl-track" />
              <circle cx="100" cy="100" r="88" className="ivl-progress" style={{ strokeDasharray: `${2 * Math.PI * 88}`, strokeDashoffset: `${2 * Math.PI * 88 * frac}` }} />
            </svg>
            <div className="ivl-time tabular" data-testid="interval-left">
              {pos.left}
            </div>
          </div>
          <div className="ivl-meta">
            {kind !== "prepare" ? t("Round {r} of {n}", { r: pos.phase.round, n: s.rounds }) : t("{n} rounds", { n: s.rounds })} · {t("{time} left", { time: mmss(Math.round(totalSeconds(s) - elapsed)) })}
          </div>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 10 }}>
            <LiveHeart />
          </div>
          <div className="ivl-buttons">
            <button className="btn secondary" aria-label={t("Stop")} onClick={() => finish(false)}>
              <Square size={18} />
            </button>
            {pausedAt === null ? (
              <button className="btn" onClick={() => setPausedAt(Date.now())}>
                <Pause size={18} /> {t("Pause")}
              </button>
            ) : (
              <button
                className="btn"
                onClick={() => {
                  setStartedAt(startedAt! + (Date.now() - pausedAt));
                  setPausedAt(null);
                }}
              >
                <Play size={18} /> {t("Resume")}
              </button>
            )}
            <button
              className="btn secondary"
              aria-label={t("Skip")}
              onClick={() => {
                // Jump to the start of the next part.
                const into = list.slice(0, pos.index + 1).reduce((a, p) => a + p.seconds, 0);
                setStartedAt(startedAt! - (into - elapsed) * 1000);
              }}
            >
              <SkipForward size={18} />
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Flame, Minus, Pause, Play, Plus } from "lucide-react";
import { TbTreadmill } from "react-icons/tb";
import { locale, t, useLanguage } from "../i18n";
import { EXERCISE_BY_NAME } from "../data/exercises";
import { PATTERNS, climbFrame } from "../lib/moveFigure";
import { formatPace } from "../lib/run";
import { beep, speak, unlockSound } from "../lib/sound";
import { actions, getState, todayKey, uid, useStore } from "../lib/store";
import {
  INCLINE,
  PRESETS,
  SPEED,
  clampIncline,
  clampSpeed,
  effort,
  isRun,
  kcalPerMin,
  metresAt,
  paceAt,
  splitsOf,
  totalClimb,
  totalKcal,
  totalMetres,
  totalSec,
  type Segment,
} from "../lib/treadmill";
import { current, endWalk, getLive, pauseWalk, resumeWalk, setIncline, setSpeed, startWalk, tooHard, useLive, walked, type LiveWalk } from "../lib/treadmillLive";
import type { WorkoutSession } from "../lib/types";
import { Segmented, Sheet, haptic, showToast, useNow } from "./ui";

const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;
const presetName = (id?: string) => {
  const p = PRESETS.find((x) => x.id === id);
  return p ? t(p.name) : t("Treadmill");
};
const kg = () => getState().profile.weightKg || 70;

/** Train › Quick start tile. Shows the walk's clock while one is going. */
export function TreadmillTile() {
  useLanguage();
  const live = useLive();
  const now = useNow(1000, !!live);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="tile" onClick={() => setOpen(true)} data-testid="treadmill-tile">
        <div className="icon-tile" style={{ background: "var(--green)" }}>
          <TbTreadmill size={18} />
        </div>
        <div>
          <div className="tile-title">{t("Treadmill")}</div>
          <div className="tile-sub">{live ? t("Walking · {time}", { time: mmss(current(live, now).elapsed) }) : t("Speed, incline & guided walks")}</div>
        </div>
      </button>
      <TreadmillSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The treadmill: set up a walk, or the walk itself while one is going. */
export function TreadmillSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  const live = useLive();
  const [saved, setSaved] = useState<WorkoutSession | null>(null);
  if (saved) return <SavedSheet open={open} session={saved} onClose={() => (setSaved(null), onClose())} />;
  if (live) return <LiveSheet open={open} walk={live} onClose={onClose} onSaved={setSaved} />;
  return <SetupSheet open={open} onClose={onClose} onSaved={setSaved} />;
}

// ── Set up: quick log or a guided walk ──────────────────────────────────────

function SetupSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (s: WorkoutSession) => void }) {
  useLanguage();
  const [tab, setTab] = useState<"quick" | "guided">("quick");
  const [kmh, setKmh] = useState(6);
  const [incline, setInc] = useState(8);
  const [minutes, setMinutes] = useState(30);
  const w = useStore((s) => s.profile.weightKg) || 70;
  const seg: Segment = { sec: minutes * 60, kmh, incline };
  const kcal = Math.round(totalKcal([seg], w));
  const flat = Math.round(totalKcal([{ ...seg, incline: 0 }], w));
  const begin = (opts: Parameters<typeof startWalk>[0]) => {
    unlockSound();
    startWalk(opts);
    speak(t("Let's go"), locale());
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("Treadmill")} full>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "quick", label: t("Quick log") },
          { value: "guided", label: t("Guided") },
        ]}
      />
      {tab === "quick" ? (
        <div data-testid="tm-quick">
          <BigStepper label={t("Speed")} unit="km/h" value={kmh} sub={isRun(kmh) ? t("Running · {pace} /km", { pace: formatPace(paceAt(kmh) / 60) }) : t("Walking · {pace} /km", { pace: formatPace(paceAt(kmh) / 60) })} onChange={(v) => setKmh(clampSpeed(v))} step={SPEED.step} fmt={(v) => v.toFixed(1)} testId="tm-speed" />
          <BigStepper label={t("Incline")} unit="%" value={incline} sub={incline === 0 ? t("Flat") : incline < 5 ? t("A gentle slope") : incline < 10 ? t("A steady hill") : t("A steep hill")} onChange={(v) => setInc(clampIncline(v))} step={INCLINE.step} fmt={(v) => String(v)} testId="tm-incline" />
          <BigStepper label={t("Time")} unit="min" value={minutes} onChange={(v) => setMinutes(Math.min(240, Math.max(1, Math.round(v))))} step={1} fmt={(v) => String(v)} testId="tm-minutes" />
          <div className="card tm-stats" data-testid="tm-estimate">
            <Stat label={t("Burned")} value={String(kcal)} unit="kcal" />
            <Stat label={t("Distance")} value={(totalMetres([seg]) / 1000).toFixed(2)} unit="km" />
            <Stat label={t("Pace")} value={formatPace(paceAt(kmh) / 60)} unit="/km" />
            <Stat label={t("Climbed")} value={String(Math.round(totalClimb([seg])))} unit="m" />
            {incline > 0 && (
              <p className="tm-note">
                <b>{t("+{n} kcal", { n: kcal - flat })}</b> {t("from the incline: the same walk flat burns {kcal} kcal.", { kcal: flat })} {t("Worked out for your {kg} kg.", { kg: Math.round(w) })}
              </p>
            )}
          </div>
          <button className="btn" style={{ marginTop: 14 }} data-testid="tm-start" onClick={() => begin({ kmh, incline })}>
            <Play size={17} /> {t("Start walking")}
          </button>
          <button
            className="btn secondary"
            style={{ marginTop: 8 }}
            data-testid="tm-save-done"
            onClick={() => {
              const s = saveWalk([seg], undefined, Date.now() - seg.sec * 1000);
              if (s) onSaved(s);
            }}
          >
            {t("I already did it: save")}
          </button>
        </div>
      ) : (
        <div data-testid="tm-guided">
          <p className="subtitle" style={{ margin: "10px 2px" }}>
            {t("Forge tells you when to change speed and incline, with a beep and a voice cue.")}
          </p>
          <div className="group">
            {PRESETS.map((p) => (
              <button key={p.id} className="row pressable tm-preset" data-testid={`tm-preset-${p.id}`} onClick={() => begin({ preset: p.id })}>
                <div className="tm-preset-top">
                  <span className="row-title">{t(p.name)}</span>
                  <span className="tm-preset-kcal">{t("~{kcal} kcal", { kcal: Math.round(totalKcal(p.segments, w)) })}</span>
                </div>
                <div className="row-sub">{t(p.detail)}</div>
                <PlanBars plan={p.segments} by={p.id === "intervals" ? "kmh" : "incline"} />
              </button>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function BigStepper({ label, unit, value, sub, onChange, step, fmt, testId }: { label: string; unit: string; value: number; sub?: string; onChange: (v: number) => void; step: number; fmt: (v: number) => string; testId: string }) {
  return (
    <div className="card tm-stepper" data-testid={testId}>
      <div className="tm-stepper-main">
        <div className="stat-label">{label}</div>
        <div className="stat-value tabular">
          {fmt(value)}
          <small> {unit}</small>
        </div>
        {sub && <div className="tm-sub">{sub}</div>}
      </div>
      <button className="tm-round" aria-label={t("Less {x}", { x: label })} onClick={() => onChange(value - step)}>
        <Minus size={20} />
      </button>
      <button className="tm-round" aria-label={t("More {x}", { x: label })} onClick={() => onChange(value + step)}>
        <Plus size={20} />
      </button>
    </div>
  );
}

const Stat = ({ label, value, unit }: { label: string; value: string; unit: string }) => (
  <div>
    <div className="stat-label">{label}</div>
    <div className="stat-value tabular">
      {value}
      <small> {unit}</small>
    </div>
  </div>
);

/** Each step of a plan as a bar: its incline (or speed), done steps lit. */
function PlanBars({ plan, by, at = -1, height = 26 }: { plan: Segment[]; by: "incline" | "kmh"; at?: number; height?: number }) {
  const max = Math.max(1, ...plan.map((s) => s[by]));
  let t0 = 0;
  return (
    <div className="tm-bars" style={{ height }} aria-hidden>
      {plan.map((s, i) => {
        const from = t0;
        t0 += s.sec;
        const state = at < 0 ? "" : at >= t0 ? "past" : at >= from ? "now" : "";
        return <span key={i} className={state} style={{ flex: s.sec, height: `${18 + (s[by] / max) * 82}%` }} />;
      })}
    </div>
  );
}

// ── Saving ──────────────────────────────────────────────────────────────────

function saveWalk(segments: Segment[], preset: string | undefined, startedAt: number): WorkoutSession | null {
  const sec = totalSec(segments);
  if (sec < 60) {
    showToast(t("Under a minute, so nothing was saved."));
    return null;
  }
  const w = kg();
  const metres = totalMetres(segments);
  const kcal = Math.round(totalKcal(segments, w));
  const running = segments.filter((s) => isRun(s.kmh)).reduce((a, s) => a + s.sec, 0) > sec / 2;
  const ex = EXERCISE_BY_NAME.get(running ? "Running, Treadmill" : "Walking, Treadmill");
  const minutes = Math.max(1, Math.round(sec / 60));
  const session: WorkoutSession = {
    id: uid(),
    date: todayKey(),
    title: preset ? presetName(preset) : running ? t("Treadmill run") : t("Treadmill walk"),
    startedAt,
    endedAt: startedAt + sec * 1000,
    exercises: [{ id: uid(), exerciseId: ex?.id ?? "treadmill", name: ex?.name ?? (running ? "Running, Treadmill" : "Walking, Treadmill"), kind: "cardio", met: Math.round(((kcal / minutes) * 60 * 10) / w) / 10, minutes }],
    kcal,
    distanceM: Math.round(metres),
    splits: splitsOf(segments),
    movingS: Math.round(sec),
    treadmill: { preset, climbM: Math.round(totalClimb(segments)), segments: segments.map((s) => ({ ...s, sec: Math.round(s.sec) })) },
  };
  actions.addSession(session);
  return session;
}

function SavedSheet({ open, session, onClose }: { open: boolean; session: WorkoutSession; onClose: () => void }) {
  useLanguage();
  const segs = session.treadmill?.segments ?? [];
  const sec = totalSec(segs);
  return (
    <Sheet open={open} onClose={onClose} title={t("Treadmill saved")}>
      <div className="card tm-saved" data-testid="tm-saved">
        <div className="tm-saved-head">
          <div className="icon-tile" style={{ background: "var(--green)" }}>
            <TbTreadmill size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 700 }}>{session.title}</div>
            <div className="tm-sub">{t("Today · {min} min", { min: Math.round(sec / 60) })}</div>
          </div>
        </div>
        <div className="tm-stats" style={{ marginTop: 12 }}>
          <Stat label={t("Burned")} value={String(session.kcal)} unit="kcal" />
          <Stat label={t("Distance")} value={((session.distanceM ?? 0) / 1000).toFixed(2)} unit="km" />
          <Stat label={t("Avg speed")} value={sec ? ((totalMetres(segs) / sec) * 3.6).toFixed(1) : "0"} unit="km/h" />
          <Stat label={t("Climbed")} value={String(session.treadmill?.climbM ?? 0)} unit="m" />
        </div>
      </div>
      <TreadmillCharts segments={segs} />
      <div className="card" style={{ marginTop: 12, fontSize: ".9rem" }}>
        {t("+{kcal} kcal added back to today's budget. It's in your run history too.", { kcal: session.kcal })}
      </div>
      <button className="btn" style={{ marginTop: 14 }} onClick={onClose}>
        {t("Done")}
      </button>
    </Sheet>
  );
}

/** Speed and incline over a walk, for the summary and run history. */
export function TreadmillCharts({ segments }: { segments: Segment[] }) {
  useLanguage();
  if (!segments.length) return null;
  return (
    <>
      <div className="section-header">{t("Speed and incline")}</div>
      <div className="card" data-testid="tm-charts">
        <div className="tm-sub" style={{ marginBottom: 6 }}>
          {t("Incline")}
        </div>
        <PlanBars plan={segments} by="incline" height={40} at={totalSec(segments)} />
        <div className="tm-sub" style={{ margin: "12px 0 6px" }}>
          {t("Speed")}
        </div>
        <PlanBars plan={segments} by="kmh" height={40} at={totalSec(segments)} />
      </div>
    </>
  );
}

// ── The walk ────────────────────────────────────────────────────────────────

/** The last finished walk of the same guided plan, to race. */
function useGhost(walk: LiveWalk) {
  const sessions = useStore((s) => s.sessions);
  return useMemo(() => {
    if (!walk.preset) return null;
    return sessions.filter((s) => s.treadmill?.preset === walk.preset && s.startedAt < walk.startedAt).sort((a, b) => b.startedAt - a.startedAt)[0] ?? null;
  }, [sessions, walk.preset, walk.startedAt]);
}

function LiveSheet({ open, walk, onClose, onSaved }: { open: boolean; walk: LiveWalk; onClose: () => void; onSaved: (s: WorkoutSession) => void }) {
  useLanguage();
  const now = useNow(250, walk.pausedAt === null);
  const c = current(walk, now);
  const done = walked(walk, now);
  const w = useStore((s) => s.profile.weightKg) || 70;
  const kcal = totalKcal(done, w);
  const metres = totalMetres(done);
  const climbed = totalClimb(done);
  const perMin = kcalPerMin(c.kmh, c.incline, w);
  const planTotal = walk.free ? 0 : totalSec(walk.plan);
  const expected = walk.free ? 0 : kcal + totalKcal(walk.plan, w) - totalKcal(walk.plan.slice(0, c.step), w) - (c.elapsed - c.stepStart) * (kcalPerMin(walk.plan[c.step].kmh, walk.plan[c.step].incline, w) / 60);
  const ghost = useGhost(walk);
  const ahead = ghost?.treadmill ? metres - metresAt(ghost.treadmill.segments, c.elapsed) : null;
  const next = !walk.free && c.step + 1 < walk.plan.length ? walk.plan[c.step + 1] : null;
  const wake = useRef<{ release: () => Promise<void> } | null>(null);

  // Keep the screen on during the walk.
  useEffect(() => {
    void (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock
      ?.request("screen")
      .then((l) => (wake.current = l))
      .catch(() => {});
    return () => void wake.current?.release().catch(() => {});
  }, []);

  // Cues: 3-2-1 beeps before a change, then a long beep and the new setting spoken.
  const lastCue = useRef("");
  useEffect(() => {
    if (walk.pausedAt !== null) return;
    const left = Math.ceil(c.left);
    const key = `${c.step}:${left}`;
    if (lastCue.current === key) return;
    const stepChanged = lastCue.current !== "" && !lastCue.current.startsWith(`${c.step}:`);
    lastCue.current = key;
    if (c.done) return;
    if (stepChanged) {
      const p = walk.plan[c.step];
      beep(1046, 450);
      haptic("medium");
      speak(t("Speed {kmh}, incline {incline} percent", { kmh: p.kmh, incline: p.incline }), locale());
    } else if (!walk.free && left <= 3 && left > 0) beep(880, 120);
  });

  const finish = () => {
    const segs = walked(walk);
    endWalk();
    const s = saveWalk(segs, walk.preset, walk.startedAt);
    if (s) {
      beep(660, 600);
      speak(t("Done. Great work!"), locale());
      onSaved(s);
    }
  };
  // A guided walk ends on its own.
  useEffect(() => {
    if (c.done && getLive() === walk) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.done]);

  const paused = walk.pausedAt !== null;
  const eff = effort(c.kmh, c.incline);
  return (
    <Sheet open={open} onClose={onClose} title={walk.preset ? presetName(walk.preset) : t("Treadmill")} full>
      <div className="tm-live" data-testid="tm-live" data-paused={paused ? "true" : "false"}>
        <div className="tm-portrait">
          {!walk.free && (
            <div className="tm-step">
              {t("Step {n} of {total}", { n: c.step + 1, total: walk.plan.length })}
            </div>
          )}
          <HillScene walk={walk} kmh={c.kmh} incline={c.incline} climbed={climbed} next={next} nextIn={c.left} ghostAhead={ahead} paused={paused} />
          <div className="tm-now">
            <div className="card tm-now-time">
              <div className="stat-label">{t("Time")}</div>
              <div className="stat-value tabular" data-testid="tm-time">
                {mmss(c.elapsed)}
              </div>
              <div className="tm-sub">{walk.free ? (paused ? t("Paused") : t("Going")) : t("{time} left", { time: mmss(planTotal - c.elapsed) })}</div>
            </div>
            <NowStepper label={t("Speed")} value={c.kmh.toFixed(1)} unit="km/h" testId="tm-live-speed" onLess={() => setSpeed(c.kmh - 0.5)} onMore={() => setSpeed(c.kmh + 0.5)} />
            <NowStepper label={t("Incline")} value={String(c.incline)} unit="%" testId="tm-live-incline" accent onLess={() => setIncline(c.incline - 1)} onMore={() => setIncline(c.incline + 1)} />
          </div>
          <FlameCard kcal={kcal} perMin={perMin} effort={eff} done={done} plan={walk.free ? null : walk.plan} expected={expected} elapsed={c.elapsed} />
          <div className="tm-row" data-testid="tm-row">
            <span>
              <b className="tabular">{(metres / 1000).toFixed(2)}</b> km
            </span>
            <span>
              <b className="tabular">{formatPace(paceAt(c.kmh) / 60)}</b> /km
            </span>
            {ahead !== null ? (
              <span data-testid="tm-vs-last">
                <b className={ahead >= 0 ? "tm-good" : ""}>
                  {ahead >= 0 ? "+" : "−"}
                  {Math.abs(Math.round(ahead))} m
                </b>{" "}
                {t("vs last")}
              </span>
            ) : (
              <span>
                <b className="tabular">{Math.round(climbed)}</b> {t("m up")}
              </span>
            )}
          </div>
        </div>
        <ConsoleView kmh={c.kmh} incline={c.incline} elapsed={c.elapsed} kcal={kcal} climbed={climbed} />
        <div className="tm-actions">
          {!walk.free && (
            <button className="btn secondary" data-testid="tm-too-hard" onClick={() => (tooHard(), showToast(t("Made the rest a bit easier")))}>
              {t("Too hard")}
            </button>
          )}
          <button className="btn secondary" data-testid="tm-pause" onClick={() => (paused ? resumeWalk() : pauseWalk())}>
            {paused ? (
              <>
                <Play size={16} /> {t("Resume")}
              </>
            ) : (
              <>
                <Pause size={16} /> {t("Pause")}
              </>
            )}
          </button>
          <button className="btn red" data-testid="tm-finish" onClick={finish}>
            {t("Finish")}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function NowStepper({ label, value, unit, onLess, onMore, accent, testId }: { label: string; value: string; unit: string; onLess: () => void; onMore: () => void; accent?: boolean; testId: string }) {
  return (
    <div className={`card tm-now-set${accent ? " accent" : ""}`} data-testid={testId}>
      <div className="stat-label">{label}</div>
      <div className="stat-value tabular">
        {value}
        <small> {unit}</small>
      </div>
      <div className="tm-now-btns">
        <button aria-label={t("Less {x}", { x: label })} onClick={onLess}>
          <Minus size={15} />
        </button>
        <button aria-label={t("More {x}", { x: label })} onClick={onMore}>
          <Plus size={15} />
        </button>
      </div>
    </div>
  );
}

/** Calories so far, with a flame that grows with effort and the burn rate over the walk. */
function FlameCard({ kcal, perMin, effort: eff, done, plan, expected, elapsed }: { kcal: number; perMin: number; effort: "easy" | "steady" | "hard"; done: Segment[]; plan: Segment[] | null; expected: number; elapsed: number }) {
  const w = kg();
  const span = plan ? totalSec(plan) : Math.max(300, elapsed * 1.25);
  const top = Math.max(8, ...done.map((s) => kcalPerMin(s.kmh, s.incline, w)), perMin) * 1.1;
  let x = 0;
  const pts: string[] = [];
  for (const s of done) {
    const y = 40 - (kcalPerMin(s.kmh, s.incline, w) / top) * 36;
    pts.push(`${((x / span) * 100).toFixed(2)},${y.toFixed(1)}`);
    x += s.sec;
    pts.push(`${((x / span) * 100).toFixed(2)},${y.toFixed(1)}`);
  }
  const lastX = (x / span) * 100;
  const lastY = pts.length ? pts[pts.length - 1].split(",")[1] : "40";
  return (
    <div className={`card tm-flame ${eff}`} data-testid="tm-flame">
      <div className="tm-flame-top">
        <Flame className="tm-flame-icon" size={eff === "hard" ? 44 : eff === "steady" ? 38 : 32} aria-hidden />
        <div className="tm-flame-main">
          <div className="stat-label">{t("Calories burned")}</div>
          <div className="stat-value tabular" data-testid="tm-kcal">
            {Math.round(kcal)}
            <small> kcal</small>
          </div>
        </div>
        <div className="tm-flame-side">
          <span className="tm-effort">{eff === "hard" ? t("Burning hard") : eff === "steady" ? t("Steady burn") : t("Easy burn")}</span>
          <div>
            <b className="stat-value tabular">{perMin.toFixed(1)}</b> <span className="tm-sub">{t("kcal/min")}</span>
          </div>
        </div>
      </div>
      <svg viewBox="0 0 100 42" preserveAspectRatio="none" className="tm-spark" aria-hidden>
        {pts.length > 0 && (
          <>
            <polygon points={`0,42 ${pts.join(" ")} ${lastX.toFixed(2)},42`} className="tm-spark-fill" />
            <polyline points={pts.join(" ")} className="tm-spark-line" />
            <line x1={lastX} x2={100} y1={lastY} y2={lastY} className="tm-spark-dash" />
          </>
        )}
      </svg>
      <div className="tm-flame-foot">
        <span>{t("Burn rate since you started")}</span>
        {plan && <span>{t("~{kcal} kcal by the end", { kcal: Math.round(expected) })}</span>}
      </div>
    </div>
  );
}

/** Lying sideways on the treadmill: just the two numbers you change, huge, with big buttons. */
function ConsoleView({ kmh, incline, elapsed, kcal, climbed }: { kmh: number; incline: number; elapsed: number; kcal: number; climbed: number }) {
  return (
    <div className="tm-console" aria-hidden={undefined}>
      <div className="tm-console-top">
        <b className="stat-value tabular">{mmss(elapsed)}</b>
        <span>
          {Math.round(kcal)} kcal · {Math.round(climbed)} {t("m up")}
        </span>
      </div>
      <div className="tm-console-grid">
        {[
          { label: t("Speed"), v: kmh.toFixed(1), u: "km/h", up: () => setSpeed(kmh + 0.5), down: () => setSpeed(kmh - 0.5) },
          { label: t("Incline"), v: String(incline), u: "%", up: () => setIncline(incline + 1), down: () => setIncline(incline - 1), accent: true },
        ].map((x) => (
          <div className={`tm-console-box${x.accent ? " accent" : ""}`} key={x.u}>
            <div>
              <div className="stat-label">{x.label}</div>
              <div className="stat-value tabular">
                {x.v}
                <small> {x.u}</small>
              </div>
            </div>
            <div className="tm-console-btns">
              <button aria-label={t("More {x}", { x: x.label })} onClick={x.up}>
                <ChevronUp size={30} />
              </button>
              <button aria-label={t("Less {x}", { x: x.label })} onClick={x.down}>
                <ChevronDown size={30} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── The hill ────────────────────────────────────────────────────────────────

const W = 390;
const H = 300;
const WX = 130; // where the walker stands
const WY = 236;
const PX_PER_M = 1.5; // height posts: pixels per metre climbed
const AHEAD_S = 120; // seconds of the walk shown ahead of the walker
/** On screen, hills are drawn three times steeper than they are, so 1% still reads as a slope. */
const angle = (incline: number) => Math.atan((Math.max(0, incline) * 3) / 100);

function useStride(kmh: number, paused: boolean) {
  const [k, setK] = useState(0);
  const pattern = isRun(kmh) ? "run" : "walk";
  const period = Math.min(2.4, Math.max(0.45, (PATTERNS[pattern].period * (pattern === "run" ? 10 : 5)) / Math.max(1, kmh)));
  const periodRef = useRef(period);
  periodRef.current = period;
  useEffect(() => {
    if (paused || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    let phase = 0;
    const loop = (now: number) => {
      phase = (phase + (now - last) / 1000 / periodRef.current) % 1;
      last = now;
      if (!document.hidden) setK(phase);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [paused]);
  return { pattern, k };
}

function HillScene({ walk, kmh, incline, climbed, next, nextIn, ghostAhead, paused }: { walk: LiveWalk; kmh: number; incline: number; climbed: number; next: Segment | null; nextIn: number; ghostAhead: number | null; paused: boolean }) {
  const { pattern, k } = useStride(kmh, paused);
  // The ground: the current slope behind and up to the change, then the next one.
  const a1 = angle(incline);
  const pxPerSec = (W - 40 - WX) / AHEAD_S;
  const changeX = next && nextIn < AHEAD_S ? WX + 30 + nextIn * pxPerSec : W + 40;
  const a2 = next ? angle(next.incline) : a1;
  const yAt = (x: number) => (x <= changeX ? WY - (x - WX) * Math.tan(a1) : WY - (changeX - WX) * Math.tan(a1) - (x - changeX) * Math.tan(a2));
  const pts: string[] = [];
  for (let x = 0; x <= W; x += 6) pts.push(`${x},${yAt(x).toFixed(1)}`);
  // Height posts every 10 m: where the ground reaches that height on screen.
  const posts: { m: number; x: number; y: number }[] = [];
  for (let m = Math.max(0, Math.floor((climbed - 60) / 10) * 10); m <= climbed + 120; m += 10) {
    const y = WY - (m - climbed) * PX_PER_M;
    let x = -1;
    for (let xx = 0; xx <= W; xx += 1) {
      if (yAt(xx) <= y) {
        x = xx;
        break;
      }
    }
    if (m === 0 && climbed < 1) continue;
    if (x > 18 && x < W - 30) posts.push({ m, x, y: yAt(x) });
  }
  const walker = (x: number, phase: number, cls: string) => {
    const frame = climbFrame(phase, incline, pattern === "run", Math.tan(a1));
    const pl = (l: { a: number[]; b: number[]; c: number[]; d?: number[] }) => [l.a, l.b, l.c, ...(l.d ? [l.d] : [])].map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ");
    return (
      <g className={`tm-walker ${cls}`} transform={`translate(${x} ${yAt(x).toFixed(1)}) scale(1.05) translate(-72 -94)`}>
        {frame.far.map((l, i) => (
          <polyline key={`f${i}`} points={pl(l)} className="move-limb move-far" />
        ))}
        {frame.trunk.map((tr, i) => (
          <polyline key={`t${i}`} points={tr.join(" ")} className="move-trunk" />
        ))}
        {frame.near.map((l, i) => (
          <polyline key={`n${i}`} points={pl(l)} className="move-limb" />
        ))}
        <circle cx={frame.head[0]} cy={frame.head[1]} r={5} className="move-head" />
      </g>
    );
  };
  // The next-change flag: right of its pole, or left of it near the edge.
  const flag = next && changeX < W - 20 ? { x: changeX + 92 > W ? changeX - 92 : changeX, y: yAt(changeX) - 60 } : null;
  const ghostX = ghostAhead === null ? null : Math.max(14, Math.min(W - 40, WX - ghostAhead * 0.9));
  return (
    <div className="tm-scene" data-testid="tm-scene" data-incline={incline} data-climbed={Math.round(climbed)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="tm-scene-svg" aria-hidden>
        <defs>
          <linearGradient id="tm-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="tm-sky-1" />
            <stop offset="1" className="tm-sky-2" />
          </linearGradient>
          <linearGradient id="tm-hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="tm-hill-1" />
            <stop offset="1" className="tm-hill-2" />
          </linearGradient>
          <filter id="tm-glow" x="-2" y="-1" width="5" height="3">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <rect width={W} height={H} fill="url(#tm-sky)" />
        {STARS.map(([x, y, r, o], i) => (
          <circle key={i} cx={x} cy={y} r={r} className="tm-star" opacity={o} />
        ))}
        <g className="tm-city">
          {CITY.map(([x, h, w], i) => (
            <rect key={i} x={x} y={200 - h} width={w} height={h + 100} />
          ))}
          <path d="M70,300 L70,98 L81,72 L92,98 L92,300 Z M104,300 L104,98 L115,72 L126,98 L126,300 Z M92,130 h12 v4 h-12 Z M186,300 v-212 h4 v212 Z M177,92 a11,7 0 1 0 22,0 a11,7 0 1 0 -22,0 Z" />
        </g>
        <path d={`M0,${H} L${pts.join(" L")} L${W},${H} Z`} fill="url(#tm-hill)" />
        <path d={`M${pts.join(" L")}`} className="tm-ridge" />
        {/* The way ahead, dashed. */}
        <path d={`M${WX + 24},${yAt(WX + 24) - 3} L${pts.filter((s) => +s.split(",")[0] > WX + 24).map((s) => `${s.split(",")[0]},${(+s.split(",")[1] - 3).toFixed(1)}`).join(" L")}`} className="tm-ahead" />
        {posts.map(({ m, x, y }) => {
          const passed = m <= climbed;
          const big = m % 50 === 0;
          // A post the walker is passing holds its sign up above their head.
          const h = Math.abs(x - WX) < 28 ? 86 : big ? 34 : 22;
          const sw = big ? 38 : 26;
          const sh = big ? 16 : 12;
          const sy = y - h - sh;
          // A sign the next-change flag would cover is left off; the post still stands.
          const covered = flag && x < flag.x + 92 + 4 && x + sw > flag.x - 4 && sy < flag.y + 36 + 4 && sy + sh > flag.y - 4;
          return (
            <g key={m} className={`tm-post${passed ? " passed" : ""}${big ? " big" : ""}`} data-testid="tm-post" data-m={m}>
              {passed && <line x1={x} x2={x} y1={y} y2={y - h} filter="url(#tm-glow)" />}
              <line x1={x} x2={x} y1={y} y2={y - h} />
              {!covered && (
                <>
                  <rect x={x} y={sy} width={sw} height={sh} rx={3} />
                  <text x={x + sw / 2} y={y - h - (big ? 4 : 3)}>
                    {m}
                    {big ? " m" : ""}
                  </text>
                </>
              )}
            </g>
          );
        })}
        {flag && next && (
          <g className="tm-flag" data-testid="tm-next">
            <line x1={changeX} x2={changeX} y1={yAt(changeX)} y2={yAt(changeX) - 58} />
            {(() => {
              const { x: fx, y: fy } = flag;
              return (
                <>
                  <rect x={fx} y={fy} width={92} height={36} rx={8} />
                  <text x={fx + 8} y={fy + 16} className="big">
                    {next.incline !== incline ? `${next.incline}%` : `${next.kmh} km/h`}
                  </text>
                  <text x={fx + 8} y={fy + 30}>
                    {t("in {time}", { time: mmss(nextIn) })}
                  </text>
                </>
              );
            })()}
          </g>
        )}
        {ghostX !== null && (
          <g data-testid="tm-ghost">
            {walker(ghostX, (k + 0.5) % 1, "ghost")}
            <text x={ghostX} y={yAt(ghostX) - 104} className="tm-ghost-label">
              {t("Last time")} · {Math.round(ghostAhead!) > 0 ? "−" : Math.round(ghostAhead!) < 0 ? "+" : ""}
              {Math.abs(Math.round(ghostAhead!))} m
            </text>
          </g>
        )}
        {walker(WX, k, "me")}
      </svg>
      <div className="tm-up" data-testid="tm-climbed">
        <b className="tabular">{Math.round(climbed)}</b>
        <span>{t("m up")}</span>
      </div>
      {walk.pausedAt !== null && <div className="tm-paused">{t("Paused")}</div>}
    </div>
  );
}

const STARS: [number, number, number, number][] = Array.from({ length: 34 }, (_, i) => [(i * 97) % W, ((i * 53) % 130) + 6, i % 3 ? 0.8 : 1.3, 0.25 + (i % 5) * 0.1]);
const CITY: [number, number, number][] = [
  [0, 60, 22],
  [24, 40, 22],
  [140, 50, 22],
  [160, 34, 22],
  [214, 70, 22],
  [240, 45, 22],
  [262, 58, 22],
  [300, 38, 22],
  [330, 52, 22],
  [356, 30, 22],
];

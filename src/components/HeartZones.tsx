import { useMemo, useState } from "react";
import { HeartPulse } from "lucide-react";
import { locale, t, useLanguage } from "../i18n";
import { CARDIO_GOAL, ZONE_COLORS, ZONE_NAMES, cardioPoints, restingAvg } from "../lib/hrZones";
import { addDays } from "../lib/progress";
import { useStore, useTodayKey } from "../lib/store";
import type { HeartSummary, WorkoutSession } from "../lib/types";
import { DevicesSheet } from "./Devices";
import { Bar, Sheet } from "./ui";

const mins = (s: number) => Math.round(s / 60);

/** Time in each zone as one bar, with minutes under it. */
export function ZoneBar({ hr, showMinutes = true }: { hr: HeartSummary; showMinutes?: boolean }) {
  useLanguage();
  const total = hr.zones.reduce((a, b) => a + b, 0) || 1;
  return (
    <div data-testid="zone-bar">
      <div className="zone-bar" role="img" aria-label={hr.zones.map((z, i) => `${t("Zone {z}", { z: i + 1 })} ${mins(z)} min`).join(", ")}>
        {hr.zones.map((z, i) => (z ? <span key={i} style={{ width: `${(z / total) * 100}%`, background: ZONE_COLORS[i] }} /> : null))}
      </div>
      {showMinutes && (
        <div className="zone-mins">
          {hr.zones.map((z, i) => (
            <span key={i}>
              <b className="tabular">{mins(z)}</b>Z{i + 1}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** A tiny line of heart rate over the workout. */
function HeartLine({ points }: { points: [number, number][] }) {
  if (points.length < 3) return null;
  // A flat line says nothing: only drawn when the heart rate moved.
  if (Math.max(...points.map((p) => p[1])) - Math.min(...points.map((p) => p[1])) < 6) return null;
  const w = 300;
  const h = 70;
  const t0 = points[0][0];
  const t1 = points[points.length - 1][0] || 1;
  const lo = Math.min(...points.map((p) => p[1])) - 5;
  const hi = Math.max(...points.map((p) => p[1])) + 5;
  const d = points.map(([s, b], i) => `${i ? "L" : "M"}${(((s - t0) / (t1 - t0 || 1)) * w).toFixed(1)},${(h - ((b - lo) / (hi - lo)) * h).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="hr-line" preserveAspectRatio="none" aria-hidden style={{ width: "100%", height: 70, display: "block", margin: "8px 0 4px" }}>
      <path d={d} fill="none" stroke="var(--red)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** Train tab: this week's cardio points (zone minutes) and resting heart rate. Shown once there's heart data. */
export function HeartWeekCard() {
  useLanguage();
  const sessions = useStore((s) => s.sessions);
  const days = useStore((s) => s.days);
  const devices = useStore((s) => s.devices);
  const today = useTodayKey();
  const [open, setOpen] = useState(false);
  const from = addDays(today, -6);
  const pts = useMemo(() => cardioPoints(sessions, from, today), [sessions, from, today]);
  const last = useMemo(() => cardioPoints(sessions, addDays(today, -13), addDays(today, -7)), [sessions, today]);
  const rest = restingAvg(days, from, today);
  const any = sessions.some((s) => s.hr) || rest !== null;
  if (!any && !devices.band && !devices.health) return null;
  return (
    <>
      <div className="section-header">{t("Heart")}</div>
      <button className="card pressable heart-card" style={{ width: "100%", textAlign: "left", display: "block" }} onClick={() => setOpen(true)} data-testid="heart-week">
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
          <span className="stat-label">
            <HeartPulse size={13} color="var(--red)" /> {t("Cardio points")}
          </span>
          <span className="stat-value tabular">
            {pts}
            <small>/ {CARDIO_GOAL}</small>
          </span>
        </div>
        <div style={{ marginTop: 8 }}>
          <Bar value={pts} max={CARDIO_GOAL} color="var(--red)" />
        </div>
        <div className="row-sub" style={{ marginTop: 8, whiteSpace: "normal" }}>
          {any
            ? [
                pts >= CARDIO_GOAL ? t("Weekly goal reached. Great heart work!") : t("{n} to go this week. A minute in zone 2–3 is 1 point, zone 4–5 is 2.", { n: CARDIO_GOAL - pts }),
                last ? (pts >= last ? t("Up from {n} last week.", { n: last }) : t("{n} last week.", { n: last })) : "",
                rest ? t("Resting heart rate {n} bpm.", { n: rest }) : "",
              ]
                .filter(Boolean)
                .join(" ")
            : t("Train with your band or watch connected to earn points.")}
        </div>
      </button>
      <DevicesSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** A finished workout: time, calories, distance, and heart rate when it was recorded. */
export function WorkoutDetailSheet({ session, onClose }: { session: WorkoutSession | null; onClose: () => void }) {
  useLanguage();
  const s = session;
  const minutes = s ? Math.round(((s.endedAt ?? s.startedAt) - s.startedAt) / 60000) : 0;
  return (
    <Sheet open={!!s} onClose={onClose} title={s ? s.title : ""}>
      {s && (
        <>
          <p className="footnote" style={{ marginTop: 0 }}>
            {new Date(s.startedAt).toLocaleString(locale(), { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
            {s.source ? ` · ${t("From {app}", { app: s.source })}` : ""}
          </p>
          <div className="card">
            <div className="stat-grid">
              <div className="stat">
                <span className="stat-label">{t("Time")}</span>
                <span className="stat-value tabular">
                  {minutes}
                  <small>min</small>
                </span>
              </div>
              <div className="stat">
                <span className="stat-label">{t("Burned")}</span>
                <span className="stat-value tabular">
                  {s.kcal}
                  <small>kcal</small>
                </span>
              </div>
              {s.distanceM ? (
                <div className="stat">
                  <span className="stat-label">{t("Distance")}</span>
                  <span className="stat-value tabular">
                    {(s.distanceM / 1000).toFixed(2)}
                    <small>km</small>
                  </span>
                </div>
              ) : (
                <div className="stat">
                  <span className="stat-label">{t("Exercises")}</span>
                  <span className="stat-value tabular">{s.exercises.length}</span>
                </div>
              )}
            </div>
          </div>
          {s.hr ? (
            <>
              <div className="section-header">{t("Heart rate")}</div>
              <div className="card" data-testid="workout-hr">
                <div className="stat-grid">
                  <div className="stat">
                    <span className="stat-label">{t("Average")}</span>
                    <span className="stat-value tabular">
                      {s.hr.avg}
                      <small>bpm</small>
                    </span>
                  </div>
                  <div className="stat">
                    <span className="stat-label">{t("Peak")}</span>
                    <span className="stat-value tabular">
                      {s.hr.max}
                      <small>bpm</small>
                    </span>
                  </div>
                </div>
                {s.hr.points && <HeartLine points={s.hr.points} />}
                <div style={{ marginTop: 10 }}>
                  <ZoneBar hr={s.hr} />
                </div>
                <div className="row-sub" style={{ marginTop: 10 }}>
                  {(() => {
                    const top = s.hr.zones.indexOf(Math.max(...s.hr.zones));
                    return t("Most of it in zone {z} ({name}).", { z: top + 1, name: t(ZONE_NAMES[top]) });
                  })()}
                </div>
              </div>
            </>
          ) : (
            <p className="footnote">{t("Pair a band or connect your watch in Profile › Watch & band to see heart rate for workouts.")}</p>
          )}
        </>
      )}
    </Sheet>
  );
}

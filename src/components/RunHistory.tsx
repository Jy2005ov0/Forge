import { useMemo, useState } from "react";
import { ChevronRight, Trophy } from "lucide-react";
import { locale, t, useLanguage } from "../i18n";
import { formatPace, pace } from "../lib/run";
import { useStore } from "../lib/store";
import type { WorkoutSession } from "../lib/types";
import { RouteSketch } from "./TrainExtras";
import { TreadmillCharts } from "./Treadmill";
import { TbTreadmill } from "react-icons/tb";
import { Sheet } from "./ui";

const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.round(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};
const movingSeconds = (r: WorkoutSession) => r.movingS ?? ((r.endedAt ?? r.startedAt) - r.startedAt) / 1000;

/** Best time over `km` straight kilometres in any one run. */
function bestOver(runs: WorkoutSession[], km: number): { seconds: number; run: WorkoutSession } | null {
  let best: { seconds: number; run: WorkoutSession } | null = null;
  for (const r of runs) {
    const s = r.splits ?? [];
    for (let i = 0; i + km <= s.length; i++) {
      const sum = s.slice(i, i + km).reduce((a, b) => a + b, 0);
      if (!best || sum < best.seconds) best = { seconds: sum, run: r };
    }
  }
  return best;
}

export function RunHistorySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  const sessions = useStore((s) => s.sessions);
  const runs = useMemo(() => sessions.filter((s) => s.distanceM && s.endedAt).sort((a, b) => b.startedAt - a.startedAt), [sessions]);
  const [picked, setPicked] = useState<WorkoutSession | null>(null);
  const longest = runs.reduce<WorkoutSession | null>((a, r) => (!a || (r.distanceM ?? 0) > (a.distanceM ?? 0) ? r : a), null);
  const month = new Date().toISOString().slice(0, 7);
  const monthKm = runs.filter((r) => r.date.startsWith(month)).reduce((a, r) => a + (r.distanceM ?? 0), 0) / 1000;
  const bests = [
    { label: t("Fastest 1 km"), v: bestOver(runs, 1) },
    { label: t("Fastest 5 km"), v: bestOver(runs, 5) },
    { label: t("Fastest 10 km"), v: bestOver(runs, 10) },
  ];
  const date = (r: WorkoutSession) => new Date(r.startedAt).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });
  return (
    <>
      <Sheet open={open} onClose={onClose} title={t("Your runs")}>
        {runs.length === 0 ? (
          <p className="footnote" style={{ marginTop: 0 }}>
            {t("Runs and walks you track show here with their route, splits and your best times.")}
          </p>
        ) : (
          <>
            <div className="run-bests" data-testid="run-bests">
              <div className="run-best">
                <span className="stat-label">{t("This month")}</span>
                <span className="stat-value tabular">
                  {monthKm.toFixed(1)}
                  <small>km</small>
                </span>
              </div>
              <div className="run-best">
                <span className="stat-label">{t("Longest")}</span>
                <span className="stat-value tabular">
                  {((longest?.distanceM ?? 0) / 1000).toFixed(1)}
                  <small>km</small>
                </span>
              </div>
              {bests
                .filter((b) => b.v)
                .map((b) => (
                  <div className="run-best" key={b.label}>
                    <span className="stat-label">
                      <Trophy size={12} aria-hidden /> {b.label}
                    </span>
                    <span className="stat-value tabular">{clock(b.v!.seconds)}</span>
                  </div>
                ))}
            </div>
            <div className="section-header">{t("History")}</div>
            <div className="group" data-testid="run-list">
              {runs.map((r) => (
                <button className="row" key={r.id} onClick={() => setPicked(r)}>
                  <div className="run-thumb">
                    {r.treadmill ? (
                      <div className="route-sketch muted" aria-hidden>
                        <TbTreadmill size={22} />
                      </div>
                    ) : (
                      <RouteSketch points={r.route ?? []} />
                    )}
                  </div>
                  <div className="row-main">
                    <div className="row-title">
                      {((r.distanceM ?? 0) / 1000).toFixed(2)} km · {r.title}
                    </div>
                    <div className="row-sub">
                      {date(r)} · {clock(movingSeconds(r))} · {formatPace(pace(r.distanceM ?? 0, movingSeconds(r)))} /km
                    </div>
                  </div>
                  <ChevronRight size={16} className="chev" />
                </button>
              ))}
            </div>
          </>
        )}
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? `${((picked.distanceM ?? 0) / 1000).toFixed(2)} km · ${date(picked)}` : ""}>
        {picked && (
          <>
            {!picked.treadmill && <RouteSketch points={picked.route ?? []} />}
            <div className="card run-stats" style={{ marginTop: 12 }}>
              <div className="stat">
                <span className="stat-label">{t("Time")}</span>
                <span className="stat-value tabular">{clock(movingSeconds(picked))}</span>
              </div>
              <div className="stat">
                <span className="stat-label">{t("Avg pace")}</span>
                <span className="stat-value tabular">
                  {formatPace(pace(picked.distanceM ?? 0, movingSeconds(picked)))}
                  <small>/km</small>
                </span>
              </div>
              <div className="stat">
                <span className="stat-label">{t("Burned")}</span>
                <span className="stat-value tabular">
                  {picked.kcal}
                  <small>kcal</small>
                </span>
              </div>
            </div>
            {picked.treadmill && (
              <>
                <p className="footnote">{t("Treadmill · climbed {m} m", { m: picked.treadmill.climbM })}</p>
                <TreadmillCharts segments={picked.treadmill.segments} />
              </>
            )}
            {picked.splits && picked.splits.length > 0 && <Splits splits={picked.splits} />}
          </>
        )}
      </Sheet>
    </>
  );
}

/** Each kilometre's time as a bar, fastest highlighted. */
export function Splits({ splits }: { splits: number[] }) {
  useLanguage();
  const fastest = Math.min(...splits);
  return (
    <>
      <div className="section-header">{t("Splits")}</div>
      <div className="group splits" data-testid="splits">
        {splits.map((s, i) => (
          <div className="split-row" key={i}>
            <span className="split-km tabular">{i + 1}</span>
            <span className="split-bar" aria-hidden>
              <span className={s === fastest ? "fast" : ""} style={{ width: `${Math.max(18, (fastest / s) * 100)}%` }} />
            </span>
            <span className="split-time tabular">
              {clock(s)}
              {s === fastest && splits.length > 1 ? " ⚡" : ""}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

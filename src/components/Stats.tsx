import { useMemo, useState } from "react";
import { BicepsFlexed, CalendarCheck, ChevronRight, Dumbbell, HeartPulse } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { EARLY_WORKOUTS, trainingStats, STRENGTH_TARGETS, type StatId, type StatValue } from "../lib/stats";
import { useStore, useTodayKey } from "../lib/store";
import { Sheet } from "./ui";

const META: Record<StatId, { label: string; icon: LucideIcon; color: string; what: string; raise: string }> = {
  strength: {
    label: "Strength",
    icon: Dumbbell,
    color: "var(--stat-str)",
    what: "Your best lifts for chest, back, legs and shoulders against your body weight, over the last 4 months.",
    raise: "Lift a little heavier or do a rep more on your main lifts.",
  },
  muscle: {
    label: "Muscle",
    icon: BicepsFlexed,
    color: "var(--stat-mus)",
    what: "Hard sets a week over the last 4 weeks. Warm-ups don't count.",
    raise: "Add a set or two to the muscles you train.",
  },
  endurance: {
    label: "Endurance",
    icon: HeartPulse,
    color: "var(--stat-end)",
    what: "Cardio minutes over the last 4 weeks: runs, rides, classes and other cardio.",
    raise: "Add a 20-minute run, ride or brisk walk.",
  },
  consistency: {
    label: "Consistency",
    icon: CalendarCheck,
    color: "var(--stat-con)",
    what: "Training days in the last 4 weeks, plus your week streak.",
    raise: "Train on one more day this week.",
  },
};

const detailText = (s: StatValue) =>
  s.id === "strength"
    ? t("Best lift ≈ {n}× body weight", { n: s.detail.toFixed(2) })
    : s.id === "muscle"
      ? t("{n} hard sets a week", { n: s.detail })
      : s.id === "endurance"
        ? t("{n} cardio minutes in 4 weeks", { n: s.detail })
        : t("{n} training days in 4 weeks", { n: s.detail });

function Delta({ n }: { n: number }) {
  if (!n) return null;
  return <span className={`stat-delta ${n > 0 ? "up" : "down"}`}>{n > 0 ? `+${n}` : n}</span>;
}

/** Four axes, strength at the top and going round clockwise. */
function Radar({ stats, size = 132 }: { stats: StatValue[]; size?: number }) {
  const c = size / 2;
  const r = c - 14;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / stats.length;
    return [c + Math.cos(a) * r * v, c + Math.sin(a) * r * v] as const;
  };
  const poly = (v: (i: number) => number) => stats.map((_, i) => pt(i, v(i)).join(",")).join(" ");
  return (
    <svg className="stats-radar" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <polygon key={k} points={poly(() => k)} className="radar-ring" />
      ))}
      {stats.map((_, i) => {
        const [x, y] = pt(i, 1);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} className="radar-axis" />;
      })}
      {stats.some((s) => s.value > 0) && <polygon points={poly((i) => Math.max(0.04, stats[i].value / 100))} className="radar-shape" />}
      {stats.map((s, i) => {
        const [x, y] = pt(i, s.value > 0 ? Math.max(0.04, s.value / 100) : 1);
        return <circle key={s.id} cx={x} cy={y} r={3.5} fill={META[s.id].color} />;
      })}
    </svg>
  );
}

/** Profile tab: Strength, Muscle, Endurance and Consistency from 0 to 100, from what's been logged. */
export function StatsCard() {
  useLanguage();
  const sessions = useStore((s) => s.sessions);
  const bodyKg = useStore((s) => s.profile.weightKg);
  const today = useTodayKey();
  const [open, setOpen] = useState(false);
  const r = useMemo(() => trainingStats(sessions, today, bodyKg), [sessions, today, bodyKg]);
  if (!sessions.some((s) => s.endedAt)) {
    // Nothing logged yet: a promise of what's coming, not a row of zeros.
    return (
      <div className="card stats-card stats-empty" data-testid="stats-card">
        <div className="stats-head">
          <span className="tile-title">{t("Your stats")}</span>
        </div>
        <div className="stats-body">
          <Radar stats={r.stats.map((x) => ({ ...x, value: 0 }))} size={96} />
          <div className="stats-empty-text">
            <div style={{ fontWeight: 700 }}>{t("Finish your first workout to unlock your stats")}</div>
            <div className="row-sub" style={{ whiteSpace: "normal" }}>
              {t("Strength, Muscle, Endurance and Consistency, from 0 to 100, worked out from what you log.")}
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <>
      <button className="card pressable stats-card" onClick={() => setOpen(true)} data-testid="stats-card">
        <div className="stats-head">
          <span className="tile-title">{t("Your stats")}</span>
          <span className="stats-level">
            {t("Level")} <b className="tabular">{r.level}</b>
            <Delta n={r.levelDelta} />
          </span>
        </div>
        {r.early && (
          <div className="row-sub stats-early" data-testid="stats-early" style={{ whiteSpace: "normal" }}>
            {t("First estimate from {n} of {total} workouts. It settles as you log more.", { n: r.workouts, total: EARLY_WORKOUTS })}
          </div>
        )}
        <div className={r.early ? "stats-body stats-body-early" : "stats-body"}>
          {/* A radar of tiny values is just a dot: bars only until there's enough to draw a shape. */}
          {!r.early && <Radar stats={r.stats} />}
          <div className="stats-bars">
            {r.stats.map((s) => {
              const M = META[s.id];
              return (
                <div className="stat-bar" key={s.id} data-testid={`stat-${s.id}`}>
                  <div className="stat-bar-top">
                    <M.icon size={14} color={M.color} aria-hidden />
                    <span className="stat-name">{t(M.label)}</span>
                    <Delta n={s.delta} />
                    <span className="stat-num tabular">{s.value}</span>
                  </div>
                  <div className="stat-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.value} aria-label={t(M.label)}>
                    <span style={{ width: `${s.value}%`, background: M.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <span className="heat-more">
          {t("How stats work")} <ChevronRight size={14} aria-hidden />
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Your stats")}>
        <div className="card stats-hero">
          <Radar stats={r.stats} size={180} />
          <div className="stats-hero-level">
            <span className="stat-label">{t("Level")}</span>
            <span className="big-number tabular">{r.level}</span>
            <span className="footnote">{t("The average of your four stats. Each one goes from 0 to 100.")}</span>
          </div>
        </div>
        <div className="group" data-testid="stats-detail">
          {r.stats.map((s) => {
            const M = META[s.id];
            return (
              <div className="row stat-row" key={s.id}>
                <span className="stat-icon" style={{ background: M.color }}>
                  <M.icon size={16} color="#fff" aria-hidden />
                </span>
                <div className="row-main">
                  <div className="row-title">
                    {t(M.label)} <Delta n={s.delta} />
                  </div>
                  <div className="row-sub">{t(M.what)}</div>
                  <div className="row-sub stat-figure">{detailText(s)}</div>
                  {s.id === r.lowest && s.value < 100 && <div className="row-sub stat-tip">{t(M.raise)}</div>}
                </div>
                <div className="row-value tabular stat-big">{s.value}</div>
              </div>
            );
          })}
        </div>
        <p className="footnote">
          {t("100 means: lifts around {c}× body weight for chest and back, {l}× for legs and {s}× for shoulders; 70 hard sets a week; 300 cardio minutes a week; and training 4 days a week for 12 weeks in a row.", {
            c: STRENGTH_TARGETS.Chest,
            l: STRENGTH_TARGETS.Legs,
            s: STRENGTH_TARGETS.Shoulders,
          })}
        </p>
      </Sheet>
    </>
  );
}

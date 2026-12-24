import { fmtW, liftUnit, wNum } from "../lib/units";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Dumbbell, Flame, Trophy } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { exName, useExerciseNames } from "../i18n/exercises";
import { trainingDays } from "../lib/lifting";
import { addDays } from "../lib/progress";
import { profileStats } from "../lib/profileStats";
import { useStore, useTodayKey } from "../lib/store";
import { Sheet } from "./ui";

const big = (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k` : String(Math.round(n)));

/** Profile tab: your training at a glance, and a year of training days. */
export function LiftingProfileCard() {
  useLanguage();
  useExerciseNames();
  const sessions = useStore((s) => s.sessions);
  const today = useTodayKey();
  const [open, setOpen] = useState(false);
  const s = useMemo(() => profileStats(sessions, today), [sessions, today]);
  // Nothing trained yet: a line about what will be here, not a row of zeros.
  if (!sessions.some((x) => x.endedAt))
    return (
      <div className="card lift-profile lift-profile-empty" data-testid="lifting-profile-empty">
        <span className="icon-tile" style={{ background: "var(--accent-fill)", color: "var(--on-accent, #fff)" }} aria-hidden>
          <Dumbbell size={18} />
        </span>
        <div className="row-main">
          <div className="row-title">{t("No workouts yet")}</div>
          <div className="row-sub wrap">{t("Your workouts, hours, weight lifted and week streak start adding up after your first session.")}</div>
        </div>
      </div>
    );
  return (
    <>
      <button className="card pressable lift-profile" onClick={() => setOpen(true)} data-testid="lifting-profile">
        <div className="lp-stats">
          <div>
            <span className="stat-value tabular">{s.workouts}</span>
            <span className="stat-label">{t("Workouts")}</span>
          </div>
          <div>
            <span className="stat-value tabular">{s.hours}</span>
            <span className="stat-label">{t("Hours")}</span>
          </div>
          <div>
            <span className="stat-value tabular">{big(wNum(s.tonnage))}</span>
            <span className="stat-label">{t("{unit} lifted", { unit: liftUnit() })}</span>
          </div>
          <div>
            <span className="stat-value tabular">
              {s.streak}
              <Flame size={16} color="var(--ember)" aria-hidden />
            </span>
            <span className="stat-label">{t("Week streak")}</span>
          </div>
        </div>
        <span className="heat-more">
          {t("Your year in training")} <ChevronRight size={14} aria-hidden />
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Your training")}>
        <YearHeatmap />
        <div className="run-bests" style={{ marginTop: 14 }}>
          <div className="run-best">
            <span className="stat-label">{t("Week streak")}</span>
            <span className="stat-value tabular">{s.streak}</span>
          </div>
          <div className="run-best">
            <span className="stat-label">{t("Best streak")}</span>
            <span className="stat-value tabular">
              {s.bestStreak}
              <small>{t("weeks")}</small>
            </span>
          </div>
        </div>
        <div className="section-header">{t("Best lifts")}</div>
        {s.lifts.length ? (
          <div className="group" data-testid="best-lifts">
            {s.lifts.map((b, i) => (
              <div className="row" key={b.exerciseId}>
                <span className={`lp-rank r${i}`}>{i === 0 ? <Trophy size={14} /> : i + 1}</span>
                <div className="row-main">
                  <div className="row-title">{exName(b.name)}</div>
                  <div className="row-sub">
                    {fmtW(b.weightKg)} × {b.reps} · {b.date}
                  </div>
                </div>
                <div className="row-value tabular">
                  ≈{fmtW(Math.round(b.e1rm))}
                  <div className="row-sub">{t("1-rep max")}</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="footnote">{t("Your heaviest lifts show here once you've logged some sets.")}</p>
        )}
      </Sheet>
    </>
  );
}

/** 53 weeks of training days, newest on the right (scrolls on small screens). */
function YearHeatmap() {
  useLanguage();
  const sessions = useStore((s) => s.sessions);
  const today = useTodayKey();
  const map = useMemo(() => trainingDays(sessions), [sessions]);
  const box = useRef<HTMLDivElement>(null);
  const weeks = 53;
  const [y, m, d] = today.split("-").map(Number);
  const mondayOffset = (new Date(y, m - 1, d).getDay() + 6) % 7;
  const start = addDays(today, -mondayOffset - (weeks - 1) * 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  const trained = days.filter((x) => (map.get(x) ?? 0) > 0 && x <= today).length;
  const level = (min: number) => (min <= 0 ? 0 : min < 30 ? 1 : min < 60 ? 2 : 3);
  useEffect(() => {
    box.current?.scrollTo({ left: box.current.scrollWidth });
  }, []);
  return (
    <div className="card" data-testid="year-heatmap">
      <div className="tile-title">{t("{n} training days this year", { n: trained })}</div>
      <div className="year-scroll" ref={box} tabIndex={0} role="region" aria-label={t("Training days this year")}>
        <div className="heatmap year" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }} role="img" aria-label={t("{n} training days this year", { n: trained })}>
          {days.map((x) => (
            <span key={x} className={`hm l${x > today ? "x" : level(map.get(x) ?? 0)}`} />
          ))}
        </div>
      </div>
      <div className="heatmap-legend muted">
        <span>{t("Less")}</span>
        {[0, 1, 2, 3].map((l) => (
          <span key={l} className={`hm l${l}`} />
        ))}
        <span>{t("More")}</span>
      </div>
    </div>
  );
}

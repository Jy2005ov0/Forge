import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Trophy } from "lucide-react";
import { locale, t, useLanguage } from "../i18n";
import { round } from "../lib/nutrition";
import { Sheet, haptic } from "./ui";

// A new personal record gets a moment of its own: full screen, confetti, the numbers.

export interface Celebration {
  name: string;
  weightKg: number;
  reps: number;
  /** Estimated one-rep max before and now. */
  before?: number | null;
  now: number;
}

let show: ((c: Celebration) => void) | null = null;
export function celebrateRecord(c: Celebration) {
  haptic("success");
  show?.(c);
}

const COLORS = ["#c6ff3d", "#ff9f0a", "#ff375f", "#64d2ff", "#ffd60a", "#bf5af2"];

export function CelebrationHost() {
  useLanguage();
  const [c, setC] = useState<Celebration | null>(null);
  useEffect(() => {
    show = setC;
    return () => {
      show = null;
    };
  }, []);
  useEffect(() => {
    if (!c) return;
    const id = setTimeout(() => setC(null), 4500);
    return () => clearTimeout(id);
  }, [c]);
  const pieces = Array.from({ length: 36 }, (_, i) => i);
  return (
    <AnimatePresence>
      {c && (
        <motion.div className="celebrate" role="alertdialog" aria-label={t("New personal record")} data-testid="celebrate" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setC(null)}>
          <div className="confetti" aria-hidden>
            {pieces.map((i) => (
              <span key={i} style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${(i % 12) * 0.08}s`, animationDuration: `${2.2 + (i % 5) * 0.3}s`, transform: `rotate(${i * 23}deg)` }} />
            ))}
          </div>
          <motion.div className="celebrate-card" initial={{ scale: 0.8, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", bounce: 0.45, duration: 0.6 }}>
            <div className="celebrate-icon">
              <Trophy size={34} />
            </div>
            <div className="celebrate-kicker">{t("New personal record")}</div>
            <div className="celebrate-lift">{c.name}</div>
            <div className="celebrate-numbers tabular">
              {c.weightKg} kg × {c.reps}
            </div>
            {c.before ? (
              <div className="celebrate-sub">{t("Estimated max {before} → {now} kg (+{pct}%)", { before: round(c.before), now: round(c.now), pct: Math.max(1, Math.round(((c.now - c.before) / c.before) * 100)) })}</div>
            ) : null}
            <div className="celebrate-tap">{t("Tap to carry on")}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Every record, newest first, by month. */
export function RecordsTimelineSheet({ open, onClose, events }: { open: boolean; onClose: () => void; events: import("../lib/records").RecordEvent[] }) {
  useLanguage();
  const months = new Map<string, typeof events>();
  for (const e of events) months.set(e.date.slice(0, 7), [...(months.get(e.date.slice(0, 7)) ?? []), e]);
  const monthName = (k: string) => {
    const [y, m] = k.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(locale(), { month: "long", year: "numeric" });
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("Records timeline")}>
      {events.length === 0 ? (
        <p className="footnote" style={{ marginTop: 0 }}>
          {t("Beat your best on a lift you've done before and it shows here.")}
        </p>
      ) : (
        <div data-testid="records-timeline">
          <p className="footnote" style={{ marginTop: 0 }}>
            {t("{n} records so far. Keep stacking them.", { n: events.length })}
          </p>
          {[...months.entries()].map(([k, list]) => (
            <div key={k}>
              <div className="record-month">{monthName(k)}</div>
              <div className="group">
                {list.map((e, i) => (
                  <div className="row with-icon" key={`${e.exerciseId}-${e.date}-${i}`}>
                    <div className="icon-tile" style={{ background: "var(--yellow)", color: "#1d1d1f" }}>
                      <Trophy size={16} />
                    </div>
                    <div className="row-main">
                      <div className="row-title">{e.name}</div>
                      <div className="row-sub">
                        {new Date(`${e.date}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" })} ·{" "}
                        {e.previous ? t("+{pct}% est. max", { pct: Math.max(1, Math.round(((e.e1rm - e.previous) / e.previous) * 100)) }) : ""}
                      </div>
                    </div>
                    <span className="row-value tabular">
                      {e.weightKg} kg × {e.reps}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

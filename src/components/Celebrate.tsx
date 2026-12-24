import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Trophy } from "lucide-react";
import { locale, t, useLanguage } from "../i18n";
import { fmtW, liftUnit, wNum } from "../lib/units";
import { Sheet, haptic } from "./ui";

// A new personal record gets a banner: the lift and the numbers, without stopping the workout.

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
    const id = setTimeout(() => setC(null), 4000);
    return () => clearTimeout(id);
  }, [c]);
  return (
    <AnimatePresence>
      {c && (
        // A small banner at the top: it never covers the set you're logging, and goes by itself.
        <motion.button
          type="button"
          className="celebrate"
          role="status"
          aria-label={t("New personal record")}
          data-testid="celebrate"
          initial={{ y: -80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -80, opacity: 0 }}
          transition={{ type: "spring", bounce: 0.3, duration: 0.5 }}
          onClick={() => setC(null)}
        >
          <span className="celebrate-icon" aria-hidden>
            <Trophy size={20} />
          </span>
          <span className="celebrate-text">
            <span className="celebrate-kicker">
              {t("New personal record")} · {c.name}
            </span>
            <span className="celebrate-numbers tabular">
              {fmtW(c.weightKg)} × {c.reps}
              {c.before ? ` · ${t("Estimated max {before} → {now} (+{pct}%)", { before: Math.round(wNum(c.before)), now: `${Math.round(wNum(c.now))} ${liftUnit()}`, pct: Math.max(1, Math.round(((c.now - c.before) / c.before) * 100)) })}` : ""}
            </span>
          </span>
        </motion.button>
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
                      {fmtW(e.weightKg)} × {e.reps}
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

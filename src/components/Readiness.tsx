import { useMemo } from "react";
import { BatteryLow, Footprints } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { readiness } from "../lib/readiness";
import { useStore, useTodayKey } from "../lib/store";

const REASONS: Record<string, () => string> = {
  "short sleep": () => t("short sleep"),
  "low energy": () => t("low energy"),
  "low mood": () => t("low mood"),
  "resting heart rate up": () => t("resting heart rate up"),
  "no rest day in a while": () => t("no rest day in a while"),
};

/** Train tab: when sleep, energy or resting heart rate say so, suggest a lighter day or a rest. */
export function ReadinessCard({ onLighter, onRecovery }: { onLighter?: () => void; onRecovery: () => void }) {
  useLanguage();
  const days = useStore((s) => s.days);
  const sessions = useStore((s) => s.sessions);
  const today = useTodayKey();
  const r = useMemo(() => readiness(days, sessions, today), [days, sessions, today]);
  if (!r || r.level === "go" || sessions.some((s) => s.date === today && s.endedAt)) return null;
  const why = r.reasons.map((k) => REASONS[k]?.() ?? k).join(", ");
  return (
    <div className="card cycle-train" data-testid="readiness" style={{ marginTop: 12 }}>
      <div className="icon-tile" style={{ background: r.level === "rest" ? "var(--indigo)" : "var(--teal)" }}>
        <BatteryLow size={17} />
      </div>
      <div className="row-main">
        <div className="tile-title">{r.level === "rest" ? t("A rest day would do you good") : t("Take it easier today")}</div>
        <div className="tile-sub" style={{ whiteSpace: "normal" }}>
          {r.level === "rest"
            ? t("Your body is asking for recovery ({why}). A walk and some stretching will help more than a hard session.", { why })
            : t("Signs you're not fully recovered ({why}). Train lighter today and you'll come back stronger.", { why })}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          {r.level === "easy" && onLighter && (
            <button className="btn small secondary" onClick={onLighter}>
              {t("Start today's plan lighter (80%)")}
            </button>
          )}
          <button className="btn small secondary" onClick={onRecovery} data-testid="recovery-session">
            <Footprints size={15} /> {t("Recovery: walk and stretch")}
          </button>
        </div>
      </div>
    </div>
  );
}

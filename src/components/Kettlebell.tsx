import { t } from "../i18n";
import { KB_WEEKS, KB_WEIGHTS } from "../lib/kettlebell";
import { KG_PER_LB, liftUnit } from "../lib/units";
import { Segmented } from "./ui";

// Bells come in round pounds where pounds are used: 18, 26, 35, 44, 53 lb.
const lbOf = (kg: number) => Math.round(kg / KG_PER_LB);
export const bellLabel = (kg: number) => (liftUnit() === "lb" ? `${lbOf(kg)} lb` : `${Math.round(kg)} kg`);
/** A bell size in kg as the bell really is: a round number of pounds where pounds are used. */
export const bellKg = (kg: number) => (liftUnit() === "lb" ? lbOf(kg) * KG_PER_LB : kg);
/** The usual bell size nearest to a weight. */
const grade = (kg: number) => KB_WEIGHTS.reduce((a, b) => (Math.abs(b - kg) < Math.abs(a - kg) ? b : a));

/** Before starting: which bell, and how the four weeks build up. */
export function KbSetup({ kg, suggested, onKg }: { kg: number; suggested: number; onKg: (kg: number) => void }) {
  const lb = liftUnit() === "lb";
  return (
    <>
      <div className="section-header">{t("Your kettlebell")}</div>
      <Segmented
        ariaLabel={t("Your kettlebell")}
        value={String(grade(kg))}
        // In pounds the bell is a round number of pounds, so the workout shows 35 lb, not 35.3.
        onChange={(v) => onKg(bellKg(Number(v)))}
        options={KB_WEIGHTS.map((w) => ({ value: String(w), label: lb ? String(lbOf(w)) : String(w), ariaLabel: bellLabel(w) }))}
      />
      <p className="footnote" data-testid="kb-suggest">
        {t("In {unit}. {weight} suits most people at your level. Pick one you can press overhead 5 times with good form.", { unit: lb ? "lb" : "kg", weight: bellLabel(suggested) })}
      </p>
      <div className="section-header">{t("How it builds")}</div>
      <div className="card kb-weeks" data-testid="kb-weeks">
        {KB_WEEKS.map((w, i) => (
          <div key={i} className="kb-week">
            <b>{t("Week {n}", { n: i + 1 })}</b>
            <span>{t("{moves} moves × {rounds} rounds", { moves: w.moves, rounds: w.rounds })}</span>
          </div>
        ))}
      </div>
      <p className="footnote">{t("A round is every move once, back to back. Rest between rounds, not between moves. The last day is the full complex.")}</p>
    </>
  );
}

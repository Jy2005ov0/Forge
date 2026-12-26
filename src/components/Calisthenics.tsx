import { Check, Lock } from "lucide-react";
import { t } from "../i18n";
import { exName } from "../i18n/exercises";
import { CALI_PATHS, caliSteps, caliTitle, type CaliEquip, type CaliState, type CaliTest } from "../lib/calisthenics";
import { ExerciseThumb } from "./ExercisePicture";
import { NumberInput, Segmented } from "./ui";

/** Before starting: what you train with, and four quick numbers. */
export function CaliSetup({ equip, test, onEquip, onTest }: { equip: CaliEquip; test: CaliTest; onEquip: (e: CaliEquip) => void; onTest: (t: CaliTest) => void }) {
  const field = (id: keyof CaliTest, label: string, unit = "", max = 200) => (
    <div className="field">
      <label htmlFor={`cali-${id}`}>{t(label)}</label>
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <NumberInput id={`cali-${id}`} className="num-input" style={{ width: 72 }} value={test[id]} min={0} max={max} emptyValue={0} onChange={(v) => onTest({ ...test, [id]: v })} />
        {unit}
      </span>
    </div>
  );
  return (
    <>
      <div className="section-header">{t("What you can train with")}</div>
      <Segmented
        ariaLabel={t("What you can train with")}
        value={equip}
        onChange={onEquip}
        options={[
          { value: "floor", label: t("Floor only") },
          { value: "bar", label: t("Pull-up bar") },
          { value: "bars", label: t("Bar + dip bars") },
        ]}
      />
      <p className="footnote">{equip === "floor" ? t("No equipment. Rows use a sturdy table; dips use a chair.") : equip === "bar" ? t("A doorway bar or a park bar. Dips use a chair or bench.") : t("A park or gym with a pull-up bar and parallel bars.")}</p>
      <div className="section-header">{t("Quick level test")}</div>
      <div className="group">
        {field("push", "Push-ups in a row")}
        {equip !== "floor" && field("pull", "Pull-ups in a row", "", 50)}
        {field("squat", "Squats in a row")}
        {field("plank", "Plank hold", t("sec"), 600)}
      </div>
      <p className="footnote">{t("Do each once now, or guess. It sets where every skill path starts, and the tests on day 14 and day 28 move you on.")}</p>
    </>
  );
}

/** The skill paths: every step, the ones done, the one you're on and what unlocks the next. */
export function CaliPaths({ cali }: { cali: CaliState }) {
  return (
    <div className="cali-paths" data-testid="cali-paths">
      {CALI_PATHS.filter((p) => caliSteps(p, cali.equip).length > 1).map((p) => {
        const steps = caliSteps(p, cali.equip);
        const on = Math.min(cali.lv[p], steps.length - 1);
        const cur = steps[on];
        const top = on === steps.length - 1;
        return (
          <div key={p} className="card cali-path" data-testid={`cali-path-${p}`}>
            <div className="cali-path-head">
              <ExerciseThumb name={cur.name} size={34} />
              <div className="row-main">
                <div className="row-title">{t(caliTitle(p, cali.equip))}</div>
                <div className="row-sub">{t("Step {n} of {total}", { n: on + 1, total: steps.length })}</div>
              </div>
            </div>
            <ol className="cali-steps">
              {steps.map((st, i) => (
                <li key={st.name} className={i < on ? "done" : i === on ? "on" : "locked"}>
                  <span className="cali-dot" aria-hidden>
                    {i < on ? <Check size={11} strokeWidth={3} /> : i > on ? <Lock size={10} /> : null}
                  </span>
                  <span className="row-main">{exName(st.name)}</span>
                  <span className="muted tabular">{st.hold ? t("{n} s", { n: st.target }) : `× ${st.target}`}</span>
                </li>
              ))}
            </ol>
            <p className="row-sub cali-next" style={{ whiteSpace: "normal" }}>
              {top ? t("Last step: keep it up to stay sharp.") : t(cur.hold ? "Hold {n} s on every set to unlock {next}." : "Do {n} on every set to unlock {next}.", { n: cur.target, next: exName(steps[on + 1].name) })}
            </p>
          </div>
        );
      })}
    </div>
  );
}

/** First test against the latest, once there's been a retest. */
export function CaliTestCompare({ cali }: { cali: CaliState }) {
  const rows: [keyof CaliTest, string, string][] = [
    ["push", "Push-ups", ""],
    ...(cali.equip !== "floor" ? ([["pull", "Pull-ups", ""]] as [keyof CaliTest, string, string][]) : []),
    ["squat", "Squats", ""],
    ["plank", "Plank", "s"],
  ];
  const changed = rows.some(([k]) => cali.test[k] !== cali.first[k]);
  if (!changed) return null;
  return (
    <div className="card" data-testid="cali-tests">
      <div className="kicker">{t("Since day 1")}</div>
      {rows.map(([k, label, unit]) => (
        <div key={k} className="cali-test-row">
          <span className="row-main">{t(label)}</span>
          <span className="muted tabular">
            {cali.first[k]}
            {unit} → <b>{cali.test[k]}{unit}</b>
          </span>
        </div>
      ))}
    </div>
  );
}

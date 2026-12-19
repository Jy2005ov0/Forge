import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { heatLevel, muscleHeat, type MuscleHeat, type Region } from "../lib/recovery";
import { useStore } from "../lib/store";
import { Sheet, useNow } from "./ui";

// The body, front and back, with each muscle coloured by its heat: cool grey when it's ready,
// amber to ember red the harder it was worked. Shapes are drawn for the left half and mirrored.

type Shape = { r?: Region; d: string };

// The same colour as the muscle on the body and its dot in the list.
const HEAT_COLOR = ["var(--bg-fill)", "var(--bh-warm)", "var(--bh-hot)", "var(--bh-max)"] as const;

const FRONT: Shape[] = [
  { r: "traps", d: "M90 58 Q82 64 70 68 L92 68 Z" },
  { r: "sideDelts", d: "M52 88 Q47 98 49 110 Q53 108 57 104 Q52 99 52 88 Z" },
  { r: "frontDelts", d: "M70 68 Q56 70 52 86 Q52 98 57 103 Q63 93 69 87 Q73 77 79 71 Z" },
  { r: "chest", d: "M79 71 Q91 66 100 68 L100 104 Q88 110 77 104 Q69 97 70 88 Q73 78 79 71 Z" },
  { r: "biceps", d: "M56 107 Q50 125 52 143 Q58 149 64 143 Q68 125 66 105 Q62 102 58 104 Z" },
  { r: "forearms", d: "M51 149 Q44 172 44 196 Q50 200 54 196 Q62 172 64 147 Q58 151 51 149 Z" },
  { d: "M42 200 Q40 214 47 218 Q54 216 54 202 Q48 198 42 200 Z" },
  { r: "obliques", d: "M74 109 Q84 113 88 113 Q85 141 88 171 Q78 167 74 150 Q70 129 74 109 Z" },
  { r: "abs", d: "M90 111 L100 111 L100 172 L91 172 Q88 141 90 111 Z" },
  { d: "M75 172 Q88 178 100 180 L100 190 Q86 188 73 178 Z" },
  { r: "quads", d: "M72 182 Q85 188 94 193 Q95 232 90 268 Q80 274 74 266 Q64 226 72 182 Z" },
  { r: "adductors", d: "M94 193 Q100 196 100 198 L100 232 Q96 250 92 247 Q96 222 94 193 Z" },
  { d: "M73 271 Q82 266 91 271 Q91 282 82 285 Q73 282 73 271 Z" },
  { r: "calves", d: "M74 288 Q70 320 76 358 Q82 363 86 358 Q92 322 88 288 Q81 284 74 288 Z" },
  { d: "M74 366 Q69 382 79 388 L92 388 Q93 375 88 364 Z" },
];

const BACK: Shape[] = [
  { r: "traps", d: "M100 54 L100 100 Q92 96 85 88 Q78 76 66 70 Q82 64 92 57 Z" },
  { r: "sideDelts", d: "M52 88 Q47 98 49 110 Q53 108 57 104 Q52 99 52 88 Z" },
  { r: "rearDelts", d: "M66 70 Q55 72 52 87 Q52 98 57 103 Q64 91 73 83 Q70 75 66 70 Z" },
  { r: "triceps", d: "M56 107 Q50 125 52 145 Q58 151 64 145 Q68 125 66 105 Q62 102 58 104 Z" },
  { r: "forearms", d: "M51 151 Q44 174 44 198 Q50 202 54 198 Q62 174 64 149 Q58 153 51 151 Z" },
  { d: "M42 202 Q40 216 47 220 Q54 218 54 204 Q48 200 42 202 Z" },
  { r: "midBack", d: "M100 100 L100 133 Q90 129 83 117 Q80 104 85 90 Q92 97 100 100 Z" },
  { r: "lats", d: "M73 84 Q80 98 83 117 Q90 129 100 135 L100 150 Q86 150 76 140 Q66 118 67 97 Q69 88 73 84 Z" },
  { r: "lowerBack", d: "M100 151 L100 177 Q90 177 82 171 Q80 159 80 145 Q90 151 100 151 Z" },
  { r: "glutes", d: "M76 173 Q90 179 100 181 L100 215 Q86 223 74 213 Q68 195 76 173 Z" },
  { r: "hamstrings", d: "M72 219 Q86 225 96 223 Q96 251 90 272 Q80 278 74 270 Q66 246 72 219 Z" },
  { d: "M74 276 Q82 272 90 276 Q90 284 82 286 Q74 284 74 276 Z" },
  { r: "calves", d: "M72 289 Q66 314 72 342 Q80 352 88 342 Q92 314 88 289 Q80 285 72 289 Z" },
  { d: "M74 362 Q69 380 79 386 L92 386 Q93 372 88 360 Z" },
];

const HEAD = (
  <>
    <ellipse cx="100" cy="32" rx="16" ry="20" className="bh-base" />
    <path d="M92 50 L108 50 L110 62 L90 62 Z" className="bh-base" />
  </>
);

function Figure({ shapes, heat, label }: { shapes: Shape[]; heat: Map<Region, number>; label: string }) {
  const draw = (s: Shape, i: number, mirror: boolean) => {
    const level = s.r ? heatLevel(heat.get(s.r) ?? 0) : -1;
    return (
      <path
        key={`${mirror ? "r" : "l"}${i}`}
        d={s.d}
        className={s.r ? `bh-muscle bh-${level}` : "bh-base"}
        transform={mirror ? "translate(200 0) scale(-1 1)" : undefined}
        data-region={s.r}
        data-level={level}
      />
    );
  };
  return (
    <figure className="bh-figure">
      <svg viewBox="36 8 128 386" role="img" aria-label={label}>
        {HEAD}
        {shapes.map((s, i) => draw(s, i, false))}
        {shapes.map((s, i) => draw(s, i, true))}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

/** Front and back side by side. */
export function BodyHeat({ muscles, size = "large" }: { muscles: MuscleHeat[]; size?: "small" | "large" }) {
  useLanguage();
  const heat = new Map(muscles.map((m) => [m.id, m.heat]));
  const hot = muscles.filter((m) => heatLevel(m.heat) > 0).map((m) => t(m.label));
  return (
    <div className={`body-heat ${size}`} data-testid="body-heat" aria-label={hot.length ? t("Worked recently: {list}", { list: hot.join(", ") }) : t("Every muscle is ready")}>
      <Figure shapes={FRONT} heat={heat} label={t("Front view")} />
      <Figure shapes={BACK} heat={heat} label={t("Back view")} />
    </div>
  );
}

export function HeatLegend() {
  useLanguage();
  return (
    <div className="bh-legend" aria-hidden>
      <span>
        <i className="bh-swatch bh-0" /> {t("Ready")}
      </span>
      <span>
        <i className="bh-swatch bh-1" /> {t("Warm")}
      </span>
      <span>
        <i className="bh-swatch bh-2" /> {t("Hot")}
      </span>
      <span>
        <i className="bh-swatch bh-3" /> {t("Just worked")}
      </span>
    </div>
  );
}

/** The Train tab's heat card: the body at a glance, and a tap for every muscle's recovery. */
export function MuscleHeatCard() {
  useLanguage();
  const sessions = useStore((s) => s.sessions);
  const now = useNow(60_000);
  const [open, setOpen] = useState(false);
  const muscles = useMemo(() => muscleHeat(sessions, now), [sessions, Math.floor(now / 600_000)]);
  const working = muscles.filter((m) => heatLevel(m.heat) > 0).sort((a, b) => b.heat - a.heat);
  const summary = working.length
    ? t("Recovering: {list}", { list: working.slice(0, 3).map((m) => t(m.label).toLowerCase()).join(", ") })
    : t("Every muscle is ready to train");
  return (
    <>
      <button className="card pressable heat-card" onClick={() => setOpen(true)} data-testid="heat-card" data-tour="muscle-heat">
        <div className="heat-card-text">
          <div className="heat-kicker">{t("Muscle heat")}</div>
          <div className="heat-title">{working.length ? t("{n} cooling down", { n: working.length }) : t("All fresh")}</div>
          <div className="row-sub" style={{ whiteSpace: "normal" }}>
            {summary}
          </div>
          <span className="heat-more">
            {t("See every muscle")} <ChevronRight size={14} aria-hidden />
          </span>
        </div>
        <BodyHeat muscles={muscles} size="small" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Muscle heat")}>
        <p className="footnote" style={{ marginTop: 0 }}>
          {t("Muscles you trained glow hot and cool down as they recover, about 3 days for big muscles and 2 for small ones. Train what's cool.")}
        </p>
        <BodyHeat muscles={muscles} />
        <HeatLegend />
        {working.length > 0 && (
          <>
            <div className="section-header">{t("Recovering")}</div>
            <p className="footnote" style={{ marginTop: 0 }}>
              {t("How much each muscle was trained. 100% is a full workout for it, about 8 hard sets.")}
            </p>
            <div className="group" data-testid="heat-recovering">
              {working.map((m) => (
                <div className="row" key={m.id}>
                  <i className={`bh-swatch bh-${heatLevel(m.heat)}`} aria-hidden />
                  <div className="row-main">
                    <div className="row-title">{t(m.label)}</div>
                    <div className="heat-bar" aria-hidden>
                      <span style={{ width: `${m.trained}%`, background: HEAT_COLOR[heatLevel(m.heat)] }} />
                    </div>
                  </div>
                  <div className="row-value tabular">
                    {t("Trained {p}%", { p: m.trained })}
                    <div className="row-sub">{t("ready in {h} h", { h: m.readyIn })}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="section-header">{t("Ready to train")}</div>
        <div className="chip-wrap" data-testid="heat-ready">
          {muscles
            .filter((m) => heatLevel(m.heat) === 0)
            .map((m) => (
              <span key={m.id} className="chip">
                {t(m.label)}
              </span>
            ))}
        </div>
      </Sheet>
    </>
  );
}

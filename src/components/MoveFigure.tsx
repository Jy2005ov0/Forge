import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Pause, Play } from "lucide-react";
import { PATTERNS, fitBox, kbBall, tempo, type Frame, type Limb } from "../lib/moveFigure";
import { t } from "../i18n";

const pts = (l: Limb) => [l.a, l.b, l.c, ...(l.d ? [l.d] : [])].map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

/** One frame of the figure: a bar on the back behind the body, then the far limbs, body, near limbs and head, and weights in the hands. Near limbs get a thin outline in the background colour so they stand out from the body. */
export function FigureSvg({ frame, box = [0, 0, 150, 100] }: { frame: Frame; box?: readonly number[] }) {
  return (
    <svg viewBox={box.map((v) => +v.toFixed(1)).join(" ")} className="move-svg" aria-hidden>
      {frame.props.map((p, i) =>
        p.t === "line" ? (
          <polyline key={i} points={p.pts.map((v) => +v.toFixed(1)).join(" ")} className="move-prop" strokeWidth={p.w ?? 1.8} />
        ) : p.t === "ring" ? (
          <circle key={i} cx={p.c[0]} cy={p.c[1]} r={p.r} className="move-prop" strokeWidth={1.8} />
        ) : p.t === "path" ? (
          <path key={i} d={p.d} className="move-prop" strokeWidth={1.4} />
        ) : null,
      )}
      {frame.props.map((p, i) => (p.t === "plate" && p.back ? <circle key={i} cx={p.c[0]} cy={p.c[1]} r={p.r} className="move-plate" /> : null))}
      {frame.far.map((l, i) => (
        <polyline key={i} points={pts(l)} className="move-limb move-far" />
      ))}
      {frame.trunk.map((tr, i) => (
        <polyline key={i} points={tr.join(" ")} className="move-trunk" />
      ))}
      {frame.near.map((l, i) => (
        <g key={i}>
          <polyline points={pts(l)} className="move-limb move-halo" />
          <polyline points={pts(l)} className="move-limb" />
        </g>
      ))}
      <circle cx={frame.head[0]} cy={frame.head[1]} r={5} className="move-head" />
      {frame.props.map((p, i) =>
        p.t === "box" ? (
          <rect key={i} x={p.c[0] - p.w / 2} y={p.c[1] - p.h / 2} width={p.w} height={p.h} rx={1.5} className="move-box" />
        ) : p.t === "kb" ? (
          <g key={i} className="move-kb">
            <circle cx={p.h[0]} cy={p.h[1]} r={p.r * 0.62} className="move-kb-handle" />
            <circle cx={kbBall(p)[0]} cy={kbBall(p)[1]} r={p.r} className="move-kb-ball" />
          </g>
        ) : p.t === "bell" ? <circle key={i} cx={p.c[0]} cy={p.c[1]} r={p.r} className="move-bell" /> : p.t === "plate" && !p.back ? <circle key={i} cx={p.c[0]} cy={p.c[1]} r={p.r} className="move-plate" /> : null,
      )}
    </svg>
  );
}

/** A drawn figure doing the exercise, over and over at a steady tempo. Tap to pause. */
export function MoveFigure({ pattern, label }: { pattern: string; label: string }) {
  const p = PATTERNS[pattern];
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [k, setK] = useState(reduce ? 1 : 0);
  const still = paused || !!reduce;
  useEffect(() => {
    if (still || !p) return;
    let raf = 0;
    // Carry on from where it was paused.
    const at = p.cyclic ? k : Math.acos(1 - 2 * k) / (2 * Math.PI);
    const t0 = performance.now() - at * p.period * 1000;
    const loop = (now: number) => {
      const secs = (now - t0) / 1000;
      if (!document.hidden) setK(p.cyclic ? (secs / p.period) % 1 : tempo(secs, p.period));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, p]);
  if (!p) return null;
  return (
    <button
      type="button"
      className="ex-hero move-figure"
      data-testid="move-figure"
      data-move={pattern}
      data-paused={still ? "true" : "false"}
      aria-label={t("{name}: how it moves", { name: label })}
      aria-pressed={paused}
      onClick={() => setPaused((x) => !x)}
    >
      <FigureSvg frame={p.frame(k)} box={fitBox(p)} />
      {!reduce && <span className="move-play">{paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}</span>}
    </button>
  );
}

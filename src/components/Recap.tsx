import { useEffect, useMemo, useState } from "react";
import { Share2, Sparkles, X } from "lucide-react";
import { locale, t, useLanguage } from "../i18n";
import { shareFile } from "../lib/native";
import { recapEnd, recapWorthy, weekRecap, type WeekRecap } from "../lib/recap";
import { CARDIO_GOAL } from "../lib/hrZones";
import { useStore, useTodayKey } from "../lib/store";
import { Sheet, showToast } from "./ui";

const W = 1080;
const H = 1350;
const INK = "#070a12";
const VOLT = "#c6ff3d";
const MUTED = "#8a93ad";

const range = (from: string, to: string) => {
  const d = (k: string) => {
    const [y, m, day] = k.split("-").map(Number);
    return new Date(y, m - 1, day);
  };
  const fmt = (x: Date) => x.toLocaleDateString(locale(), { day: "numeric", month: "short" });
  return `${fmt(d(from))} – ${fmt(d(to))}`;
};
const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}` : `${m}m`);

/** Draw the recap card (1080 × 1350, Instagram portrait). */
export async function drawRecap(canvas: HTMLCanvasElement, r: WeekRecap, name: string) {
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  // The app's display font, when it's loaded; the system font otherwise.
  await Promise.all([document.fonts?.load("700 64px Unbounded"), document.fonts?.load("500 32px 'Space Grotesk'")].map((p) => p?.catch(() => {}))).catch(() => {});
  const display = (size: number, weight = 700) => `${weight} ${size}px Unbounded, system-ui, sans-serif`;
  const body = (size: number, weight = 500) => `${weight} ${size}px 'Space Grotesk', system-ui, sans-serif`;

  c.fillStyle = INK;
  c.fillRect(0, 0, W, H);
  // A soft glow in the corner.
  const g = c.createRadialGradient(W - 120, 120, 20, W - 120, 120, 700);
  g.addColorStop(0, "rgba(198,255,61,0.28)");
  g.addColorStop(1, "rgba(198,255,61,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);

  const pad = 84;
  c.textBaseline = "alphabetic";
  c.fillStyle = VOLT;
  c.font = display(30);
  c.fillText("FORGE", pad, 132);
  c.fillStyle = MUTED;
  c.font = body(32);
  c.textAlign = "right";
  c.fillText(range(r.from, r.to), W - pad, 132);
  c.textAlign = "left";

  c.fillStyle = "#fff";
  c.font = display(84);
  c.fillText(name ? t("{name}'s week", { name }) : t("My week"), pad, 270, W - pad * 2);

  // Four big numbers.
  const tiles: [string, string][] = [
    [String(r.workouts), r.workouts === 1 ? t("workout") : t("workouts")],
    [hm(r.minutes), t("training")],
    [r.kcalBurned.toLocaleString(locale()), t("kcal burned")],
    // Cardio points need a band or watch; without one, steps or days logged instead.
    r.cardio
      ? [String(r.cardio), t("cardio points of {n}", { n: CARDIO_GOAL })]
      : r.avgSteps
        ? [r.avgSteps.toLocaleString(locale()), t("steps a day")]
        : [`${r.daysLogged}/7`, t("days of food logged")],
  ];
  const tw = (W - pad * 2 - 28) / 2;
  tiles.forEach(([v, label], i) => {
    const x = pad + (i % 2) * (tw + 28);
    const y = 330 + Math.floor(i / 2) * 230;
    c.fillStyle = "rgba(255,255,255,0.06)";
    roundRect(c, x, y, tw, 200, 36);
    c.fill();
    c.fillStyle = i === 0 ? VOLT : "#fff";
    c.font = display(76);
    c.fillText(v, x + 40, y + 112, tw - 80);
    c.fillStyle = MUTED;
    c.font = body(30);
    c.fillText(label, x + 40, y + 160, tw - 80);
  });

  // New records.
  let y = 850;
  c.fillStyle = "#fff";
  c.font = display(36);
  c.fillText(r.records.length ? t("New records") : t("This week"), pad, y);
  y += 62;
  c.font = body(36);
  if (r.records.length) {
    for (const rec of r.records.slice(0, 3)) {
      c.fillStyle = VOLT;
      c.fillText("▲", pad, y);
      c.fillStyle = "#fff";
      c.fillText(`${rec.name}`, pad + 50, y, 620);
      c.textAlign = "right";
      c.fillText(`${rec.weightKg} kg × ${rec.reps}`, W - pad, y);
      c.textAlign = "left";
      y += 58;
    }
  }
  const lines = [
    r.daysLogged ? (r.daysLogged === 1 ? t("Protein goal hit {n} of 1 day", { n: r.proteinDays }) : t("Protein goal hit {n} of {d} days", { n: r.proteinDays, d: r.daysLogged })) : "",
    r.weightChange !== null ? t("Weight {change} kg · now {kg} kg", { change: `${r.weightChange > 0 ? "+" : ""}${r.weightChange}`, kg: r.weightKg ?? "" }) : "",
    r.avgSteps && r.cardio ? t("{n} steps a day", { n: r.avgSteps.toLocaleString(locale()) }) : "",
  ].filter(Boolean);
  c.fillStyle = "#c9cfdf";
  // Room for four lines under the heading, records first.
  for (const l of lines.slice(0, Math.max(1, 4 - r.records.length))) {
    c.fillText(l, pad, y, W - pad * 2);
    y += 58;
  }

  c.fillStyle = MUTED;
  c.font = body(28);
  c.fillText(t("Tracked with Forge"), pad, H - 80);
  c.fillStyle = VOLT;
  c.beginPath();
  c.arc(W - pad - 14, H - 90, 14, 0, Math.PI * 2);
  c.fill();
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function useWeekRecap() {
  const sessions = useStore((s) => s.sessions);
  const log = useStore((s) => s.log);
  const days = useStore((s) => s.days);
  const weights = useStore((s) => s.weights);
  const profile = useStore((s) => s.profile);
  const today = useTodayKey();
  return useMemo(() => weekRecap({ sessions, log, days, weights, profile }, recapEnd(today)), [sessions, log, days, weights, profile, today]);
}

/** The recap card as a picture, with Share. */
export function RecapSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  const r = useWeekRecap();
  const name = useStore((s) => s.profile.name.trim().split(/\s+/)[0] ?? "");
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const canvas = document.createElement("canvas");
    void drawRecap(canvas, r, name).then(() =>
      canvas.toBlob((b) => {
        if (cancelled || !b) return;
        setBlob(b);
        setUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(b);
        });
      }, "image/png"),
    );
    return () => {
      cancelled = true;
    };
  }, [open, r, name]);
  const share = async () => {
    if (!blob) return;
    try {
      await shareFile(`Forge-week-${r.to}.png`, blob, t("My week on Forge"));
    } catch (e) {
      if ((e as Error).name !== "AbortError") showToast(t("Couldn't share: {msg}", { msg: (e as Error).message }));
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("Your week")}>
      <div className="recap-preview" data-testid="recap-card">
        {url ? <img src={url} alt={t("Your week: {w} workouts, {m} minutes, {k} kcal burned", { w: r.workouts, m: r.minutes, k: r.kcalBurned })} /> : <div className="recap-loading" />}
      </div>
      <button className="btn" style={{ marginTop: 14 }} onClick={() => void share()} disabled={!blob} data-testid="recap-share">
        <Share2 size={18} /> {t("Share")}
      </button>
      <p className="footnote">{t("A picture of your last seven days, sized for Instagram, WhatsApp and stories.")}</p>
    </Sheet>
  );
}

const DISMISS = "forge-recap-dismissed";
const dismissed = (to: string) => {
  try {
    return localStorage.getItem(DISMISS) === to;
  } catch {
    return false;
  }
};

/** Today: on Sunday and Monday, "Your week is ready" with the recap card. */
export function RecapBanner() {
  useLanguage();
  const r = useWeekRecap();
  const today = useTodayKey();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(() => dismissed(r.to));
  const [y, m, d] = today.split("-").map(Number);
  const day = new Date(y, m - 1, d).getDay();
  const forced = (globalThis as { __forgeRecapDay?: boolean }).__forgeRecapDay;
  if (!(forced || day === 0 || day === 1) || hidden || !recapWorthy(r)) return null;
  return (
    <>
      <div className="card recap-banner" data-testid="recap-banner">
        <button className="recap-open pressable" onClick={() => setOpen(true)}>
          <span className="recap-icon" aria-hidden>
            <Sparkles size={20} />
          </span>
          <span className="row-main">
            <span className="row-title">{t("Your week is ready")}</span>
            <span className="row-sub">
              {t(r.workouts === 1 ? "1 workout · {k} kcal burned. Tap to see and share." : "{w} workouts · {k} kcal burned. Tap to see and share.", { w: r.workouts, k: r.kcalBurned.toLocaleString(locale()) })}
            </span>
          </span>
        </button>
        <button
          className="icon-btn"
          aria-label={t("Hide")}
          onClick={() => {
            try {
              localStorage.setItem(DISMISS, r.to);
            } catch {
              /* private mode */
            }
            setHidden(true);
          }}
        >
          <X size={16} />
        </button>
      </div>
      <RecapSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

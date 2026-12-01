import { useEffect, useState } from "react";
import { Bluetooth, ChevronRight, HeartPulse, RefreshCw, Watch } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { connectHealth, disconnectHealth, healthAppName, openHealthSettings, syncHealth } from "../lib/health";
import { bluetoothSupported, findBands, forgetBand, ownPicker, pairBand, pairWith, reconnectBand, useHeart, type FoundBand } from "../lib/heartRate";
import { ZONE_COLORS, ZONE_FLOOR, ZONE_NAMES, maxHrOf, zoneOf } from "../lib/hrZones";
import { platform } from "../lib/platform";
import { actions, useStore } from "../lib/store";
import { Sheet, Stepper, Switch, showToast, useNow } from "./ui";

const ago = (ms: number) => {
  const m = Math.round(ms / 60_000);
  return m < 1 ? t("just now") : m < 60 ? t("{n} min ago", { n: m }) : t("{n} h ago", { n: Math.round(m / 60) });
};

/** Profile row: "Watch & band", with what's connected. */
export function DevicesRow() {
  useLanguage();
  const devices = useStore((s) => s.devices);
  const heart = useHeart();
  const [open, setOpen] = useState(false);
  const parts = [devices.health ? healthAppName() : "", devices.band ? devices.band.name : ""].filter(Boolean);
  return (
    <>
      <button className="row with-icon" onClick={() => setOpen(true)} data-testid="devices-row">
        <div className="icon-tile" style={{ background: "var(--red)" }}>
          <Watch size={17} />
        </div>
        <div className="row-main">
          <div className="row-title">{t("Watch & band")}</div>
          <div className="row-sub">{parts.length ? parts.join(" · ") + (heart.status === "on" && heart.bpm ? ` · ♥ ${heart.bpm}` : "") : t("Connect a Xiaomi band, smartwatch or heart-rate strap")}</div>
        </div>
        <ChevronRight size={16} className="chev" />
      </button>
      <DevicesSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function DevicesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  const devices = useStore((s) => s.devices);
  const profile = useStore((s) => s.profile);
  const heart = useHeart();
  const [busy, setBusy] = useState<null | "health" | "sync" | "band">(null);
  useNow(30_000, open);
  const app = healthAppName();
  const maxHr = maxHrOf(profile);

  const toggleHealth = async (on: boolean) => {
    if (!on) {
      disconnectHealth();
      return;
    }
    setBusy("health");
    const r = await connectHealth();
    setBusy(null);
    actions.setDevices({ healthBlocked: !!r.blocked });
    if (r.blocked) return;
    if (!r.ok) showToast(r.message || t("Couldn't connect to {app}.", { app }));
    else showToast(r.message ? t("Connected · {what}", { what: r.message }) : t("Connected to {app}", { app }));
  };
  const syncNow = async () => {
    setBusy("sync");
    const r = await syncHealth(true);
    setBusy(null);
    showToast(r.summary ? t("Synced · {what}", { what: r.summary }) : t("Synced. Nothing new from your watch."));
  };
  const [picking, setPicking] = useState(false);
  const pair = async () => {
    if (!(devices.band && heart.status !== "on") && ownPicker()) return setPicking(true);
    setBusy("band");
    const r = devices.band && heart.status !== "on" ? (await reconnectBand(), { ok: true as const, name: devices.band.name }) : await pairBand();
    setBusy(null);
    if (r.ok) showToast(t("{name} connected", { name: r.name }));
    else if (r.message) showToast(t("Couldn't connect: {msg}", { msg: r.message }));
  };

  const zone = heart.bpm ? zoneOf(heart.bpm, maxHr) : 0;
  const bandStatus =
    heart.status === "on" && heart.bpm
      ? t("Live · zone {z} {name}", { z: zone, name: zone ? t(ZONE_NAMES[zone - 1]) : t("Resting") })
      : heart.status === "connecting"
        ? t("Connecting…")
        : heart.status === "lost"
          ? t("Out of range. Is heart rate broadcast on?")
          : t("Paired");

  return (
    <Sheet open={open} onClose={onClose} title={t("Watch & band")}>
      <p className="footnote" style={{ marginTop: 0 }}>
        {t("Forge works with any band or watch whose app shares with {app}: Xiaomi Smart Band (Mi Fitness), Amazfit (Zepp), Huawei, Samsung, Garmin, Fitbit and Apple Watch.", { app })}
      </p>

      <div className="section-header">{app}</div>
      <div className="group">
        <div className="field">
          <label htmlFor="health-switch">
            <HeartPulse size={16} aria-hidden style={{ verticalAlign: -3, marginRight: 6 }} />
            {t("Sync with {app}", { app })}
          </label>
          <Switch checked={devices.health} onChange={(v) => void toggleHealth(v)} label={t("Sync with {app}", { app })} />
        </div>
        {devices.health && (
          <button className="row" onClick={() => void syncNow()} disabled={busy === "sync"} data-testid="health-sync">
            <div className="row-main">
              <div className="row-title">{busy === "sync" ? t("Syncing…") : t("Sync now")}</div>
              <div className="row-sub">{devices.healthSyncAt ? t("Last synced {when}", { when: ago(Date.now() - devices.healthSyncAt) }) : t("Not synced yet")}</div>
            </div>
            <RefreshCw size={16} className="chev" aria-hidden />
          </button>
        )}
        {devices.health && platform === "android" && (
          <button className="row" onClick={() => void openHealthSettings()}>
            <div className="row-main">
              <div className="row-title">{t("Choose what Forge can see")}</div>
            </div>
            <ChevronRight size={16} className="chev" />
          </button>
        )}
      </div>
      {devices.healthBlocked && platform !== "android" && (
        <div className="warn-box" role="alert" data-testid="health-blocked">
          <p className="footnote warn-note" style={{ margin: 0 }}>
            {t("This copy of Forge can't use Apple Health: it was installed with a free Apple ID, and Apple only lets apps signed with a paid developer account use Health. Live heart rate over Bluetooth still works.")}
          </p>
          {!devices.band && (
            <button className="btn secondary" style={{ marginTop: 10 }} onClick={() => void pair()} disabled={busy === "band" || !bluetoothSupported()} data-testid="blocked-pair">
              <Bluetooth size={18} /> {t("Pair a band or strap")}
            </button>
          )}
        </div>
      )}
      <p className="footnote">{t("Brings in steps, sleep, resting heart rate, weigh-ins and the workouts you record on the watch, with their heart rate. Weights you log in Forge are saved there too.")}</p>

      <div className="section-header">{t("Live heart rate")}</div>
      <div className="group">
        {devices.band ? (
          <>
            <div className="row" data-testid="band-status">
              <div className={`hr-live ${heart.status === "on" ? "on" : ""}`} aria-hidden>
                <HeartPulse size={18} />
              </div>
              <div className="row-main">
                <div className="row-title">{devices.band.name}</div>
                <div className="row-sub">{bandStatus}</div>
              </div>
              {heart.status === "on" && heart.bpm ? (
                <span className="hr-bpm tabular" style={{ color: zone ? ZONE_COLORS[zone - 1] : undefined }}>
                  {heart.bpm}
                  <small>bpm</small>
                </span>
              ) : (
                <button className="btn small" onClick={() => void pair()} disabled={busy === "band"}>
                  {t("Connect")}
                </button>
              )}
            </div>
            <button className="row" onClick={() => void forgetBand()}>
              <div className="row-main">
                <div className="row-title" style={{ color: "var(--red)" }}>
                  {t("Forget this band")}
                </div>
              </div>
            </button>
          </>
        ) : (
          <button className="row with-icon" onClick={() => void pair()} disabled={busy === "band" || !bluetoothSupported()} data-testid="pair-band">
            <div className="icon-tile" style={{ background: "var(--blue)" }}>
              <Bluetooth size={17} />
            </div>
            <div className="row-main">
              <div className="row-title">{busy === "band" ? t("Looking for bands…") : t("Pair a band or strap")}</div>
              <div className="row-sub">{bluetoothSupported() ? t("See your heart rate live while you train") : t("Open Forge on your phone to use Bluetooth.")}</div>
            </div>
            <ChevronRight size={16} className="chev" />
          </button>
        )}
      </div>
      <p className="footnote">{t("Shows your heart rate and zone during workouts, runs and the interval timer, and saves time in each zone with the workout.")}</p>

      <div className="section-header">{t("Heart-rate zones")}</div>
      <div className="group">
        <div className="field">
          <label>{t("Max heart rate")}</label>
          <Stepper value={maxHr} min={120} max={230} onChange={(v) => actions.updateProfile({ maxHr: v })} format={(v) => `${v} bpm`} label={t("Max heart rate")} />
        </div>
        <div className="zone-legend" data-testid="zone-legend">
          {ZONE_NAMES.map((n, i) => (
            <div className="zone-legend-row" key={n}>
              <span className="zone-dot" style={{ background: ZONE_COLORS[i] }} aria-hidden />
              <span className="zone-name">
                {t("Zone {z}", { z: i + 1 })} · {t(n)}
              </span>
              <span className="zone-range tabular">
                {Math.round(ZONE_FLOOR[i] * maxHr)}
                {i < 4 ? `–${Math.round(ZONE_FLOOR[i + 1] * maxHr) - 1}` : "+"}
              </span>
            </div>
          ))}
        </div>
      </div>
      <p className="footnote">
        {profile.maxHr ? t("Set by you.") : t("Worked out from your age ({age}). If you know your real maximum, set it here.", { age: profile.age })}{" "}
        {profile.maxHr && (
          <button className="link" onClick={() => actions.updateProfile({ maxHr: undefined })}>
            {t("Use my age instead")}
          </button>
        )}
      </p>

      {picking && <BandPicker onClose={() => setPicking(false)} />}
      <details className="help-box">
        <summary>{t("How to connect a Xiaomi band")}</summary>
        <ol>
          <li>{platform === "ios" ? t("In Mi Fitness, open Profile › Third-party data › Health, and turn on steps, sleep, heart rate and workouts.") : t("In Mi Fitness, open Profile › Third-party data › Health Connect, and allow steps, sleep, heart rate and workouts.")}</li>
          <li>{t("Here, turn on Sync with {app}. Forge brings in the band's data each time you open it.", { app })}</li>
          <li>{t("For live heart rate during a workout: bands with Heart rate broadcast (Xiaomi Smart Band 10, many Amazfit, Huawei and Garmin watches, and chest straps) can pair directly. Turn broadcast on in the band's settings, then tap Pair a band or strap.")}</li>
        </ol>
      </details>
    </Sheet>
  );
}

/** Forge's own list of bands and watches: connected ones first, then what's nearby. */
function BandPicker({ onClose }: { onClose: () => void }) {
  useLanguage();
  const [list, setList] = useState<FoundBand[]>([]);
  const [scanning, setScanning] = useState(true);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let stop: (() => Promise<void>) | null = null;
    let done = false;
    setScanning(true);
    findBands((l) => !done && setList(l))
      .then((s) => {
        stop = s;
        if (done) void s();
      })
      .catch((e) => setProblem(t("Couldn't look for bands: {msg}", { msg: (e as Error).message ?? String(e) })));
    const timer = setTimeout(() => setScanning(false), 15_000);
    return () => {
      done = true;
      clearTimeout(timer);
      void stop?.();
    };
  }, [round]);
  const pick = async (b: FoundBand) => {
    setBusy(b.id);
    setProblem("");
    const r = await pairWith(b);
    setBusy(null);
    if (r.ok) {
      showToast(t("{name} connected", { name: r.name }));
      onClose();
    } else setProblem(r.message);
  };
  return (
    <Sheet open onClose={onClose} title={t("Pair a band or strap")}>
      <p className="footnote" style={{ marginTop: 0 }}>
        {t("Bands already connected to this phone are listed too. Turn on Heart rate broadcast on the band first if it has it.")}
      </p>
      {problem && (
        <div className="warn-box" role="alert" data-testid="band-problem">
          <p className="footnote warn-note" style={{ margin: 0 }}>
            {problem}
          </p>
        </div>
      )}
      <div className="section-header">{scanning ? t("Looking for bands…") : t("Found")}</div>
      {list.length ? (
        <div className="group" data-testid="band-list">
          {list.map((b) => (
            <button key={b.id} className="row with-icon" onClick={() => void pick(b)} disabled={!!busy}>
              <div className="icon-tile" style={{ background: b.hr ? "var(--red)" : "var(--gray, #8e8e93)" }}>
                {b.hr ? <HeartPulse size={17} /> : <Bluetooth size={17} />}
              </div>
              <div className="row-main">
                <div className="row-title">{b.name}</div>
                <div className="row-sub">
                  {busy === b.id
                    ? t("Connecting…")
                    : [b.hr ? t("Sends heart rate") : null, b.connected ? t("Connected to this phone") : t("Nearby")].filter(Boolean).join(" · ")}
                </div>
              </div>
              <ChevronRight size={16} className="chev" />
            </button>
          ))}
        </div>
      ) : (
        !scanning && <p className="footnote">{t("No bands found. Make sure Bluetooth is on and the band is close by, with Heart rate broadcast turned on.")}</p>
      )}
      {!scanning && (
        <button className="btn secondary" style={{ marginTop: 14 }} onClick={() => setRound((r) => r + 1)} data-testid="band-rescan">
          <RefreshCw size={18} /> {t("Look again")}
        </button>
      )}
    </Sheet>
  );
}

/** A small live heart-rate badge for workouts, runs and the interval timer. Hidden with no band. */
export function LiveHeart({ compact }: { compact?: boolean }) {
  useLanguage();
  const heart = useHeart();
  const profile = useStore((s) => s.profile);
  if (heart.status !== "on" || !heart.bpm || Date.now() - heart.at > 15_000) return null;
  const z = zoneOf(heart.bpm, maxHrOf(profile));
  return (
    <span className={`live-heart ${compact ? "compact" : ""}`} data-testid="live-heart" style={{ ["--zone" as string]: z ? ZONE_COLORS[z - 1] : "var(--label-2)" }}>
      <HeartPulse size={compact ? 14 : 16} aria-hidden />
      <b className="tabular">{heart.bpm}</b>
      {!compact && <span>{z ? t("Zone {z}", { z }) : t("Resting")}</span>}
    </span>
  );
}

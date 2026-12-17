import { DevicesRow } from "../components/Devices";
import { clearExerciseMedia } from "../lib/exerciseMedia";
import { clearCrashLog, crashReport, readCrashLog } from "../lib/crashLog";
import { TabTip } from "../components/TabTip";
import { BuddiesRow } from "../components/Buddies";
import { LiftingProfileCard } from "../components/LiftingProfile";
import { StatsCard } from "../components/Stats";
import { CalorieTargetEditor } from "../components/CalorieTarget";
import { useRef, useState } from "react";
import { BadgesRow } from "../components/Badges";
import { PregnancySection, StepsSettings, SupplementsRow, TextSizeSection } from "../components/ProfileExtras";
import { MealIdeasRow } from "../components/MealIdeas";
import { PeopleList, PhotoPicker } from "../components/People";
import { CycleCalendar } from "../components/CycleCalendar";
import { CycleHistorySheet, LockedCycle, PillSettingsGroup, PinSheet } from "../components/CycleCare";
import { lockNow, useCycleOpen } from "../lib/cycleLock";
import { AnimatePresence, motion } from "motion/react";
import { Activity, Bell, Bug, Settings, CalendarDays, CalendarHeart, ChevronRight, Dumbbell, FileDown, FileText, Flame, History, Languages, LineChart, Lock, Moon, MoonStar, Save, Upload, Scale, Sun, SunMoon, Target, Trash2, TrendingDown, TrendingUp, User } from "lucide-react";
import { NumberInput, Segmented, SPRING, Sheet, Stepper, Switch, showToast } from "../components/ui";
import { LANGUAGES, chooseLanguage, loadTranslations, locale, t, useLanguage } from "../i18n";
import { ALLERGENS, DISLIKES, dislikeLabel, isPresetDislike, parseDislike } from "../lib/allergens";
import { averageLength, cycleStatus } from "../lib/cycle";
import { fromBackup, toBackup, toCsv, toPdf } from "../lib/export";
import { shareFile } from "../lib/native";
import { isNative } from "../lib/platform";
import { getState, replaceState, todayKey, useTodayKey } from "../lib/store";
import type { SheetKind } from "../App";
import { bmi, bmr, round, targets, tdee } from "../lib/nutrition";
import { bmiWords, healthyWeightRange } from "../lib/recommend";
import { confirmDialog } from "../lib/platform";
import { actions, useStore } from "../lib/store";
import type { Profile as P } from "../lib/types";
import { firstName } from "../lib/names";

const ACTIVITY: { value: P["activity"]; label: string; sub: string }[] = [
  { value: 1.2, label: "Sedentary", sub: "Desk job, little exercise" },
  { value: 1.375, label: "Lightly active", sub: "Exercise 1–3 days a week" },
  { value: 1.55, label: "Moderately active", sub: "Exercise 3–5 days a week" },
  { value: 1.725, label: "Very active", sub: "Hard training 6–7 days a week" },
  { value: 1.9, label: "Athlete", sub: "Twice a day or a physical job" },
];

const GOALS: { value: P["goal"]; label: string; sub: string; icon: typeof Target; color: string }[] = [
  { value: "lose", label: "Lose fat", sub: "Calorie deficit, keep muscle", icon: TrendingDown, color: "var(--orange)" },
  { value: "maintain", label: "Maintain & tone", sub: "Stay at your weight, recompose", icon: Target, color: "var(--blue)" },
  { value: "gain", label: "Build muscle", sub: "Small calorie surplus", icon: TrendingUp, color: "var(--green)" },
];

/** A goal weight the person types in themselves, with the healthy range for their height as a guide. */
function GoalWeightField({ p, set }: { p: P; set: (x: Partial<P>) => void }) {
  if (p.goal === "maintain" || !p.heightCm) return null;
  const { min: lo, max: hi } = healthyWeightRange(p.heightCm);
  const hint = p.goal === "lose" ? Math.min(hi, round(p.weightKg - 3, 1)) : Math.max(lo, round(p.weightKg + 3, 1));
  return (
    <>
      <div className="group" style={{ marginTop: 12 }}>
        <div className="field">
          <label htmlFor="goal-kg">{t("Goal weight")}</label>
          <NumberInput
            id="goal-kg"
            value={p.goalKg ?? 0}
            emptyValue={0}
            min={0}
            max={300}
            inputMode="decimal"
            placeholder={p.weightKg ? t("e.g. {kg}", { kg: hint }) : ""}
            onChange={(v) => set({ goalKg: v >= 30 ? v : undefined })}
          />
          <span className="muted" style={{ width: 28 }}>
            kg
          </span>
        </div>
      </div>
      <p className="footnote">{t("Optional. A healthy weight for your height is {lo}–{hi} kg.", { lo, hi })}</p>
    </>
  );
}

/** Foods someone just doesn't eat: tap a group, or type anything ("I don't eat vege", "durian"). */
function DislikesSection({ p }: { p: P }) {
  const [text, setText] = useState("");
  const list = p.dislikes ?? [];
  const toggle = (d: string) => actions.updateProfile({ dislikes: list.includes(d) ? list.filter((x) => x !== d) : [...list, d] });
  const add = () => {
    const d = parseDislike(text);
    setText("");
    if (!d) return;
    if (!list.includes(d)) actions.updateProfile({ dislikes: [...list, d] });
    showToast(t("Leaving out {food}", { food: dislikeLabel(d).toLowerCase() }));
  };
  const custom = list.filter((d) => !isPresetDislike(d));
  return (
    <>
      <div className="section-header">{t("Foods I don't eat")}</div>
      <div className="cup-grid" role="group" aria-label={t("Foods I don't eat")}>
        {DISLIKES.map((d) => {
          const on = list.includes(d.value);
          return (
            <button key={d.value} className={`chip ${on ? "active" : ""}`} aria-pressed={on} onClick={() => toggle(d.value)}>
              {t(d.label)}
            </button>
          );
        })}
        {custom.map((d) => (
          <button key={d} className="chip active" aria-label={t("Eat {food} again", { food: d })} onClick={() => toggle(d)}>
            {d} ✕
          </button>
        ))}
      </div>
      <form
        className="group"
        style={{ marginTop: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="field">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("e.g. I don't eat vege, durian")} aria-label={t("Another food you don't eat")} enterKeyHint="done" />
          <button type="submit" className="link bold tap" disabled={!text.trim()}>
            {t("Add")}
          </button>
        </div>
      </form>
      <p className="footnote">{t("Your meal plan and food suggestions leave these out and make up the calories with other foods. You can still log them.")}</p>
    </>
  );
}

const DIETS: { value: P["diet"]; label: string }[] = [
  { value: "anything", label: "Anything" },
  { value: "halal", label: "Halal" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan", label: "Vegan" },
];

const AGE: [number, number] = [13, 100];
const HEIGHT: [number, number] = [120, 230];
const WEIGHT: [number, number] = [30, 300];

function NumField({ label, value, unit, onChange, range, draft }: { label: string; value: number; unit: string; onChange: (v: number) => void; range: [number, number]; draft?: boolean }) {
  return (
    <div className="field" data-tour={`field-${label.toLowerCase()}`}>
      <label>{t(label)}</label>
      {/* While onboarding the form may be blank or half-typed; on the Profile tab only sensible values are saved. */}
      <NumberInput value={value} onChange={onChange} min={draft ? 0 : range[0]} max={range[1]} emptyValue={draft ? 0 : undefined} integer={label !== "Weight"} aria-label={t(label)} />
      <span className="muted" style={{ width: 28 }}>
        {t(unit)}
      </span>
    </div>
  );
}

function ProfileFields({ p, set, draft, sexPicked = true }: { p: P; set: (x: Partial<P>) => void; draft?: boolean; sexPicked?: boolean }) {
  return (
    <>
      <div className="group">
        <div className="field">
          <label htmlFor="pf-name">{t("Name")}</label>
          <input id="pf-name" value={p.name} placeholder={t("Optional")} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="field">
          <label>{t("Sex")}</label>
          <div style={{ width: 170 }}>
            <Segmented
              value={sexPicked ? p.sex : ("" as P["sex"])}
              onChange={(v) => set({ sex: v })}
              options={[
                { value: "male", label: t("Male") },
                { value: "female", label: t("Female") },
              ]}
            />
          </div>
        </div>
        <NumField label="Age" value={p.age} unit="yrs" range={AGE} draft={draft} onChange={(v) => set({ age: v })} />
        <NumField label="Height" value={p.heightCm} unit="cm" range={HEIGHT} draft={draft} onChange={(v) => set({ heightCm: v })} />
        <NumField label="Weight" value={p.weightKg} unit="kg" range={WEIGHT} draft={draft} onChange={(v) => set({ weightKg: v })} />
      </div>
    </>
  );
}

function OptionList<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; sub?: string; icon?: typeof Target; color?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div>
      {options.map((o) => {
        const Icon = o.icon;
        return (
          <button key={String(o.value)} className={`option-card pressable ${o.value === value ? "selected" : ""}`} onClick={() => onChange(o.value)} aria-pressed={o.value === value}>
            {Icon && (
              <div className="icon-tile" style={{ background: o.color }}>
                <Icon size={18} />
              </div>
            )}
            <div className="row-main">
              <div style={{ fontWeight: 600 }}>{t(o.label)}</div>
              {o.sub && <div className="row-sub">{t(o.sub)}</div>}
            </div>
          </button>
        );
      })}
    </div>
  );
}

function TimeField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="time" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} style={{ width: "auto", minWidth: 120, flex: "none" }} />
    </div>
  );
}

/** Period tracking: settings, log a start date, recent periods. */
function CycleSection() {
  const p = useStore((s) => s.profile);
  const periods = useStore((s) => s.periods);
  const today = useTodayKey();
  const [calendar, setCalendar] = useState(false);
  const [history, setHistory] = useState(false);
  const [pin, setPin] = useState<"set" | null>(null);
  const [lockMenu, setLockMenu] = useState(false);
  const unlocked = useCycleOpen();
  const c = p.cycle;
  const set = (x: Partial<typeof c>) => actions.updateProfile({ cycle: { ...c, ...x } });
  if (c.on && !unlocked)
    return (
      <>
        <div className="section-header">
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <CalendarHeart size={14} /> {t("Cycle")}
          </span>
        </div>
        <LockedCycle testId="cycle-locked-profile" />
      </>
    );
  const status = cycleStatus(c, periods, today);
  const learned = averageLength(periods, 0);
  const show = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
  };
  return (
    <>
      <div className="section-header">
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <CalendarHeart size={14} /> {t("Cycle")}
        </span>
      </div>
      <div className="group">
        <div className="field">
          <label>{t("Track my cycle")}</label>
          <Switch checked={c.on} onChange={(on) => set({ on })} label={t("Track my cycle")} />
        </div>
        {c.on && (
          <>
            <div className="field">
              <label>{t("Cycle length")}</label>
              <Stepper value={c.length} min={21} max={40} onChange={(length) => set({ length })} format={(v) => t("{n} days", { n: v })} label={t("cycle length")} />
            </div>
            <div className="field">
              <label>{t("Period length")}</label>
              <Stepper value={c.periodDays} min={2} max={10} onChange={(periodDays) => set({ periodDays })} format={(v) => t("{n} days", { n: v })} label={t("period length")} />
            </div>
            <div className="field">
              <label>{t("Period reminder")}</label>
              <Switch checked={c.remind} onChange={(remind) => set({ remind })} label={t("Period reminder")} />
            </div>
            <button className="row with-icon" onClick={() => setCalendar(true)}>
              <div className="icon-tile" style={{ background: "var(--pink-fill)" }}>
                <CalendarDays size={17} />
              </div>
              <div className="row-main">
                <div className="row-title">{t("Period calendar")}</div>
                <div className="row-sub">{t("Tap the days of each period, past ones too")}</div>
              </div>
              <ChevronRight size={16} className="chev" />
            </button>
            <button className="row with-icon" onClick={() => setHistory(true)}>
              <div className="icon-tile" style={{ background: "var(--indigo)" }}>
                <History size={17} />
              </div>
              <div className="row-main">
                <div className="row-title">{t("History and health check")}</div>
                <div className="row-sub">{t("How regular your cycles are, and anything to ask a doctor about")}</div>
              </div>
              <ChevronRight size={16} className="chev" />
            </button>
          </>
        )}
      </div>
      {c.on && (
        <>
          <div className="group" style={{ marginTop: 12 }}>
            <div className="field">
              <label>
                {t("Eat a little more before my period")}
                <span className="field-sub">{t("+150 kcal a day in the luteal phase")}</span>
              </label>
              <Switch checked={!!c.lutealKcal} onChange={(lutealKcal) => set({ lutealKcal })} label={t("Eat a little more before my period")} />
            </div>
            <div className="field">
              <label>
                {t("Show fertile window")}
                <span className="field-sub">{t("An estimate, not birth control")}</span>
              </label>
              <Switch checked={!!c.fertile} onChange={(fertile) => set({ fertile })} label={t("Show fertile window")} />
            </div>
          </div>
          <PillSettingsGroup />
          <div className="group" style={{ marginTop: 12 }}>
            <button className="row with-icon" onClick={() => (c.pin ? setLockMenu(true) : setPin("set"))} data-testid="cycle-lock-row">
              <div className="icon-tile" style={{ background: c.pin ? "var(--green)" : "var(--label-3)" }}>
                <Lock size={17} />
              </div>
              <div className="row-main">
                <div className="row-title">{t("Privacy lock")}</div>
                <div className="row-sub">{c.pin ? t("On · a PIN opens your cycle") : t("Off · keep your cycle private on a shared phone")}</div>
              </div>
              <ChevronRight size={16} className="chev" />
            </button>
          </div>
        </>
      )}
      {c.on && periods.length > 0 && (
        <div className="group" role="group" style={{ marginTop: 12 }} aria-label={t("Logged periods")}>
          {[...periods]
            .reverse()
            .slice(0, 6)
            .map((x) => (
              <div className="row" key={x.id}>
                <div className="row-main">
                  <div className="row-title">{x.end && x.end !== x.date ? `${show(x.date)} – ${show(x.end)}` : show(x.date)}</div>
                </div>
                <button className="icon-btn" aria-label={t("Remove period on {date}", { date: show(x.date) })} onClick={() => actions.removePeriod(x.id)}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
        </div>
      )}
      <CycleCalendar open={calendar} onClose={() => setCalendar(false)} />
      <CycleHistorySheet open={history} onClose={() => setHistory(false)} />
      <PinSheet open={pin === "set"} mode="set" onClose={() => setPin(null)} />
      <Sheet open={lockMenu} onClose={() => setLockMenu(false)} title={t("Privacy lock")}>
        <div className="group">
          <button
            className="row"
            onClick={() => {
              setLockMenu(false);
              lockNow();
            }}
          >
            <div className="row-main">
              <div className="row-title">{t("Lock now")}</div>
            </div>
          </button>
          <button
            className="row"
            onClick={() => {
              setLockMenu(false);
              setPin("set");
            }}
          >
            <div className="row-main">
              <div className="row-title">{t("Change PIN")}</div>
            </div>
          </button>
          <button
            className="row"
            onClick={() => {
              setLockMenu(false);
              set({ pin: undefined });
              showToast(t("Cycle lock is off"));
            }}
          >
            <div className="row-main">
              <div className="row-title" style={{ color: "var(--red)" }}>
                {t("Turn the lock off")}
              </div>
            </div>
          </button>
        </div>
        <p className="footnote">{t("The lock covers the cycle card, calendar, pill and training tips. It closes when you leave the app, after five minutes, or when someone else's profile is used. Each person's cycle is only ever shown in their own profile.")}</p>
      </Sheet>
      {c.on && (
        <p className="footnote">
          {status && learned ? `${t("Your cycles average {n} days.", { n: learned })} ` : ""}
          {t("Predictions are estimates for planning training and food, not medical advice or contraception. Cycle data stays on your phone.")}
        </p>
      )}
    </>
  );
}

/** Replace everything on this phone with a backup file, after asking. */
async function restoreBackup(file?: File) {
  if (!file) return;
  const saved = fromBackup(await file.text());
  if (!saved) return showToast(t("That isn't a Forge backup file."));
  if (await confirmDialog(t("Restore this backup?"), t("Everything on this phone will be replaced with the backup from {date}.", { date: new Date(file.lastModified).toLocaleDateString(locale()) }), t("Restore"))) {
    if (saved.language && saved.language !== "en") await loadTranslations();
    replaceState(saved);
    showToast(t("Backup restored"));
  }
}

function exportName(ext: string) {
  return `Forge-${todayKey()}.${ext}`;
}

let reopenSettings = false;

export function ProfileScreen({ openSheet }: { openSheet: (k: SheetKind) => void }) {
  useLanguage();
  const openBodyCheck = () => openSheet("bodyCheck");
  const p = useStore((s) => s.profile);
  // Changing the language rebuilds every screen; Settings stays open through it.
  const [settings, setSettings] = useState(() => {
    const again = reopenSettings;
    reopenSettings = false;
    return again;
  });
  const personId = useStore((s) => s.personId);
  const tg = targets(p);
  const b = bmi(p);
  const weights = useStore((s) => s.weights);
  // Only a goal weight the person set themselves; otherwise the hero offers to set one.
  const goalKg = p.goal !== "maintain" ? p.goalKg : undefined;
  const first = weights[0];
  const startKg = first?.kg ?? p.weightKg;
  const startDate = first?.date ?? todayKey();
  const goalProgress = goalKg === undefined || startKg === goalKg ? 0 : Math.max(0, Math.min(1, (startKg - p.weightKg) / (startKg - goalKg)));
  const jumps = [
    { id: "about", label: t("About you") },
    { id: "goal", label: t("Goal") },
    { id: "training", label: t("Training") },
    { id: "diet", label: t("Diet") },
    { id: "fasting", label: t("Fasting") },
    { id: "people", label: t("People") },
  ];
  return (
    <div className="screen">
      <div className="today-top">
        <p className="today-date">{p.name}</p>
      </div>
      <div className="title-line">
        <h1 className="large-title">{t("Profile")}</h1>
        <button className="icon-btn settings-btn" aria-label={t("Settings")} data-testid="open-settings" onClick={() => setSettings(true)}>
          <Settings size={20} />
        </button>
      </div>
      <p className="subtitle screen-intro">{t("Your numbers drive every target and plan in the app.")}</p>
      <TabTip tab="profile" />

      {/* Who you are and where you're heading, at a glance. */}
      <div className="card profile-hero" data-testid="profile-hero">
        <div className="profile-hero-top">
          {p.photo ? (
            <img className="profile-avatar" src={p.photo} alt="" />
          ) : (
            <span className="profile-avatar initial" aria-hidden>
              {(p.name.trim()[0] ?? "?").toUpperCase()}
            </span>
          )}
          <div className="row-main">
            <div className="profile-name">{firstName(p.name) || t("You")}</div>
            <div className="row-sub">
              {p.age ? `${p.age} · ` : ""}
              {p.heightCm ? `${p.heightCm} cm · ` : ""}
              {t(DIETS.find((d) => d.value === p.diet)?.label ?? "Anything")}
            </div>
            <div className="train-tags">
              <span className="tag tag-accent">{t(GOALS.find((g) => g.value === p.goal)?.label ?? "")}</span>
              <span className="tag">{t("{n} kcal a day", { n: tg.kcal.toLocaleString() })}</span>
            </div>
          </div>
        </div>
        {goalKg !== undefined && p.weightKg > 0 && (
          <div className="profile-goal" data-testid="profile-goal">
            <div className="profile-goal-line">
              <span>
                <b className="profile-goal-now tabular">{round(p.weightKg, 1)}</b> {t("kg now")}
              </span>
              <span className="muted">{t("Goal {kg} kg", { kg: goalKg })}</span>
            </div>
            <div className="bar">
              <div style={{ background: "var(--accent-fill, var(--blue))", transform: `scaleX(${goalProgress})`, transformOrigin: "left" }} />
            </div>
            <div className="footnote" style={{ margin: "6px 0 0" }}>
              {startKg !== p.weightKg
                ? t(startKg > p.weightKg ? "{kg} kg down since {date}" : "{kg} kg up since {date}", {
                    kg: round(Math.abs(startKg - p.weightKg), 1),
                    date: new Date(startDate).toLocaleDateString(locale(), { day: "numeric", month: "short" }),
                  })
                : t("Log your weight in Progress to follow it here.")}
            </div>
          </div>
        )}
        {goalKg === undefined && p.goal !== "maintain" && p.weightKg > 0 && (
          <button
            className="link bold tap profile-goal-set"
            onClick={() => document.querySelector("#goal-kg")?.scrollIntoView({ behavior: "smooth", block: "center" })}
          >
            <Target size={15} aria-hidden /> {t("Set a goal weight")}
          </button>
        )}
        <div className="profile-hero-stats">
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-label">
              <Scale size={13} /> BMI
            </span>
            <span className="stat-value">{round(b, 1)}</span>
            <span className="row-sub">{t(bmiWords(b))}</span>
          </div>
          <div className="stat">
            <span className="stat-label">
              <Flame size={13} /> {t("Resting")}
            </span>
            <span className="stat-value">
              {round(bmr(p))}
              <small>kcal</small>
            </span>
            <span className="row-sub">{t("BMR")}</span>
          </div>
          <div className="stat">
            <span className="stat-label">
              <Activity size={13} /> {t("Maintain")}
            </span>
            <span className="stat-value">
              {round(tdee(p))}
              <small>kcal</small>
            </span>
            <span className="row-sub">{t("Target {kcal}", { kcal: tg.kcal })}</span>
          </div>
        </div>
        </div>
      </div>

      <div className="chips profile-jump" role="group" aria-label={t("Profile sections")}>
        {jumps.map((j) => (
          <button key={j.id} className="chip" onClick={() => document.querySelector(`.page.current [data-jump=${j.id}]`)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            {j.label}
          </button>
        ))}
      </div>

      <StatsCard />
      <LiftingProfileCard />
      <div className="group" style={{ marginTop: 12 }}>
        <BuddiesRow />
      </div>

      <div className="section-header today-section" data-jump="about">{t("About you")}</div>
      <PhotoPicker id={personId} name={p.name} photo={p.photo} onChange={(photo) => actions.updateProfile({ photo })} />
      <ProfileFields p={p} set={actions.updateProfile} />

      <div className="group" style={{ marginTop: 12 }}>
        <button className="row with-icon" onClick={openBodyCheck}>
          <div className="icon-tile" style={{ background: "var(--teal)" }}>
            <Scale size={17} />
          </div>
          <div className="row-main">
            <div className="row-title">{t("Body check")}</div>
            <div className="row-sub">{t("BMI calculator with training and diet advice")}</div>
          </div>
          <ChevronRight size={16} className="chev" />
        </button>
        <button className="row with-icon" onClick={() => openSheet("progress")}>
          <div className="icon-tile" style={{ background: "var(--blue)" }}>
            <LineChart size={17} />
          </div>
          <div className="row-main">
            <div className="row-title">{t("Progress")}</div>
            <div className="row-sub">{t("Weight, body measurements, photos and water")}</div>
          </div>
          <ChevronRight size={16} className="chev" />
        </button>
        <MealIdeasRow />
        <SupplementsRow />
        <BadgesRow />
      </div>

      <div className="section-header today-section" data-jump="goal">{t("Goal")}</div>
      <OptionList options={GOALS} value={p.goal} onChange={(goal) => actions.updateProfile({ goal })} />
      <GoalWeightField p={p} set={(x) => actions.updateProfile(x)} />
      <div className="section-header today-section">{t("Daily calorie target")}</div>
      <CalorieTargetEditor />

      <div className="section-header today-section">{t("Activity level")}</div>
      <OptionList options={ACTIVITY} value={p.activity} onChange={(activity) => actions.updateProfile({ activity })} />

      <div className="section-header today-section" data-jump="training">{t("Training")}</div>
      <div className="group">
        <div className="field">
          <label>{t("Experience")}</label>
          <div style={{ width: 230 }}>
            <Segmented
              value={p.experience}
              onChange={(experience) => actions.updateProfile({ experience })}
              options={[
                { value: "beginner", label: t("New") },
                { value: "intermediate", label: t("1–3 yrs") },
                { value: "advanced", label: t("3+ yrs") },
              ]}
            />
          </div>
        </div>
        <div className="field">
          <label>{t("Days per week")}</label>
          <Stepper value={p.trainingDays} min={2} max={6} onChange={(trainingDays) => actions.updateProfile({ trainingDays })} />
        </div>
      </div>

      <StepsSettings />

      <div className="section-header today-section" data-jump="diet">{t("Diet")}</div>
      <div className="chips">
        {DIETS.map((d) => (
          <button key={d.value} className={`chip ${p.diet === d.value ? "active" : ""}`} aria-pressed={p.diet === d.value} onClick={() => actions.updateProfile({ diet: d.value })}>
            {t(d.label)}
          </button>
        ))}
      </div>

      <div className="section-header today-section">{t("Allergies & foods to avoid")}</div>
      <div className="chips" role="group" aria-label={t("Allergies")}>
        {ALLERGENS.map((a) => {
          const on = p.allergies.includes(a.value);
          return (
            <button
              key={a.value}
              className={`chip ${on ? "active" : ""}`}
              aria-pressed={on}
              onClick={() => actions.updateProfile({ allergies: on ? p.allergies.filter((x) => x !== a.value) : [...p.allergies, a.value] })}
            >
              {t(a.label)}
            </button>
          );
        })}
      </div>
      <p className="footnote">
        {t("Foods that usually contain these{halal} are marked and left out of your meal plan. Recipes vary, so always check with the seller.", {
          halal: p.diet === "halal" ? t(", pork or alcohol") : "",
        })}
      </p>

      <DislikesSection p={p} />

      <div className="section-header today-section" data-jump="fasting">
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <MoonStar size={14} /> {t("Fasting")}
        </span>
      </div>
      <div className="group">
        <div className="field">
          <label>{t("Mode")}</label>
          <div style={{ width: 230 }}>
            <Segmented
              ariaLabel={t("Fasting")}
              value={p.fasting}
              onChange={(fasting) => actions.updateProfile({ fasting })}
              options={[
                { value: "off", label: t("Off") },
                { value: "ramadan", label: t("Ramadan") },
                { value: "16:8", label: "16:8" },
              ]}
            />
          </div>
        </div>
        {p.fasting === "ramadan" && (
          <>
            <TimeField id="pf-sahur" label={t("Sahur ends (imsak)")} value={p.fastTimes.sahur} onChange={(sahur) => actions.updateProfile({ fastTimes: { ...p.fastTimes, sahur } })} />
            <TimeField id="pf-iftar" label={t("Iftar (maghrib)")} value={p.fastTimes.iftar} onChange={(iftar) => actions.updateProfile({ fastTimes: { ...p.fastTimes, iftar } })} />
          </>
        )}
        {p.fasting === "16:8" && (
          <TimeField id="pf-window" label={t("Eating window starts")} value={p.fastTimes.windowStart} onChange={(windowStart) => actions.updateProfile({ fastTimes: { ...p.fastTimes, windowStart } })} />
        )}
      </div>
      {p.fasting !== "off" && (
        <p className="footnote">
          {p.fasting === "ramadan"
            ? t("Meals become Sahur, Iftar and Moreh. Set the times for your area — they change through the month.")
            : t("You eat for 8 hours and fast for 16. Today shows when your window opens and closes.")}
        </p>
      )}

      <div className="section-header today-section" data-jump="people">{t("People")}</div>
      <PeopleList />
      <p className="footnote">{t("Everyone shares this phone, with their own plan, food log, workouts and weight.")}</p>

      {p.sex === "female" && <CycleSection />}
      <PregnancySection />

      <SettingsSheet
        open={settings}
        onClose={() => {
          reopenSettings = false;
          setSettings(false);
        }}
      />
    </div>
  );
}

/** Settings: how the app looks and behaves, and your data. Kept apart from Profile, which is about you. */
function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  const p = useStore((s) => s.profile);
  const theme = useStore((s) => s.theme);
  const reminders = useStore((s) => s.reminders);
  const language = useStore((s) => s.language);
  const [exporting, setExporting] = useState<null | "csv" | "pdf" | "backup">(null);
  const restoreInput = useRef<HTMLInputElement>(null);
  const backUp = async () => {
    setExporting("backup");
    try {
      await shareFile(exportName("json").replace("Forge-", "Forge-backup-"), new Blob([toBackup(getState())], { type: "application/json" }), t("Forge backup"));
    } catch (e) {
      if ((e as Error).name !== "AbortError") showToast(t("Couldn't export: {msg}", { msg: (e as Error).message }));
    } finally {
      setExporting(null);
    }
  };

  const doExport = async (kind: "csv" | "pdf") => {
    setExporting(kind);
    try {
      const s = getState();
      const blob = kind === "csv" ? new Blob(["\uFEFF" + toCsv(s)], { type: "text/csv;charset=utf-8" }) : await toPdf(s, todayKey());
      await shareFile(exportName(kind), blob, kind === "csv" ? t("Forge data (CSV)") : t("Forge 30-day report"));
    } catch (e) {
      if ((e as Error).name !== "AbortError") showToast(t("Couldn't export: {msg}", { msg: (e as Error).message }));
    } finally {
      setExporting(null);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("Settings")} full>
      <div data-testid="settings">
      <div className="section-header" style={{ marginTop: 0 }}>{t("Appearance")}</div>
      <div className="group">
        <div className="field">
          <label>{t("Light or dark")}</label>
            <Segmented
              className="icon-seg"
              ariaLabel={t("Appearance")}
              value={theme}
              onChange={actions.setTheme}
              options={[
                { value: "system", label: <SunMoon size={18} />, ariaLabel: t("Match phone setting") },
                { value: "light", label: <Sun size={18} />, ariaLabel: t("Light") },
                { value: "dark", label: <Moon size={18} />, ariaLabel: t("Dark") },
              ]}
            />
        </div>
      </div>
      <LookPicker />
      <TextSizeSection />

      <div className="section-header">{t("Watch & band")}</div>
      <div className="group">
        <DevicesRow />
      </div>

      <div className="section-header">
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Bell size={14} /> {t("Reminders")}
        </span>
      </div>
      <div className="group">
        <div className="field">
          <label>{p.fasting === "ramadan" ? t("Sahur and iftar") : t("Meals")}</label>
          <Switch checked={reminders.meals} onChange={(meals) => actions.setReminders({ meals })} label={t("Meal reminders")} />
        </div>
        {reminders.meals && p.fasting !== "ramadan" && (
          <>
            <TimeField id="rm-b" label={t("Breakfast")} value={reminders.breakfast} onChange={(breakfast) => actions.setReminders({ breakfast })} />
            <TimeField id="rm-l" label={t("Lunch")} value={reminders.lunch} onChange={(lunch) => actions.setReminders({ lunch })} />
            <TimeField id="rm-d" label={t("Dinner")} value={reminders.dinner} onChange={(dinner) => actions.setReminders({ dinner })} />
          </>
        )}
        <div className="field">
          <label>{t("Drink water")}</label>
          <Switch checked={reminders.water} onChange={(water) => actions.setReminders({ water })} label={t("Water reminders")} />
        </div>
        <div className="field">
          <label>{t("Gym days")}</label>
          <Switch checked={reminders.gym} onChange={(gym) => actions.setReminders({ gym })} label={t("Gym reminders")} />
        </div>
        {reminders.gym && <TimeField id="rm-g" label={t("Gym time")} value={reminders.gymTime} onChange={(gymTime) => actions.setReminders({ gymTime })} />}
      </div>
      <p className="footnote">
        {isNative
          ? t("Gym reminders and a running workout show Clock in / Clock out buttons — on your Apple Watch or Wear OS watch too.")
          : t("Reminders work in the iPhone and Android apps. In a browser they can't be scheduled.")}
      </p>

      <div className="section-header">
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Languages size={14} /> {t("Language")}
        </span>
      </div>
      <div className="group">
        {LANGUAGES.map((l) => (
          <button key={l.value} className="row" onClick={() => {
              if (l.value !== language) reopenSettings = true;
              void chooseLanguage(l.value);
            }} aria-pressed={language === l.value} lang={l.locale}>
            <span className="row-main row-title">{l.label}</span>
            {language === l.value && <span className="check-mark" aria-hidden>✓</span>}
          </button>
        ))}
      </div>

      <div className="section-header">{t("Data")}</div>
      <div className="group">
        <button className="row with-icon" onClick={() => doExport("csv")} disabled={!!exporting}>
          <div className="icon-tile" style={{ background: "var(--green)" }}>
            {exporting === "csv" ? <div className="spinner" style={{ borderTopColor: "#fff" }} /> : <FileDown size={17} />}
          </div>
          <div className="row-main">
            <div className="row-title">{t("Export data (CSV)")}</div>
            <div className="row-sub">{t("Food log, workouts, weight and water")}</div>
          </div>
        </button>
        <button className="row with-icon" onClick={() => doExport("pdf")} disabled={!!exporting}>
          <div className="icon-tile" style={{ background: "var(--red)" }}>
            {exporting === "pdf" ? <div className="spinner" style={{ borderTopColor: "#fff" }} /> : <FileText size={17} />}
          </div>
          <div className="row-main">
            <div className="row-title">{t("30-day report (PDF)")}</div>
            <div className="row-sub">{t("To share with a coach, trainer or doctor")}</div>
          </div>
        </button>
      </div>
      <div className="group" style={{ marginTop: 12 }}>
        <button className="row with-icon" onClick={backUp} disabled={!!exporting}>
          <div className="icon-tile" style={{ background: "var(--blue)" }}>
            {exporting === "backup" ? <div className="spinner" style={{ borderTopColor: "#fff" }} /> : <Save size={17} />}
          </div>
          <div className="row-main">
            <div className="row-title">{t("Back up to a file")}</div>
            <div className="row-sub">{t("Everyone's data, to keep safe or move to a new phone")}</div>
          </div>
        </button>
        <button className="row with-icon" onClick={() => restoreInput.current?.click()}>
          <div className="icon-tile" style={{ background: "var(--indigo)" }}>
            <Upload size={17} />
          </div>
          <div className="row-main">
            <div className="row-title">{t("Restore from a file")}</div>
            <div className="row-sub">{t("Bring back a Forge backup")}</div>
          </div>
        </button>
        <input
          ref={restoreInput}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label={t("Backup file")}
          onChange={(e) => {
            void restoreBackup(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <ProblemReportRow />
      <div className="group" style={{ marginTop: 12 }}>
        <button
          className="row"
          style={{ color: "var(--red)" }}
          onClick={async () => {
            if (await confirmDialog(t("Delete all data?"), t("Your logs, workouts, custom foods and profile on this phone will be erased. This can't be undone."))) {
              actions.resetAll();
              void clearExerciseMedia().catch(() => undefined);
              showToast(t("All data deleted"));
            }
          }}
        >
          {t("Delete all data")}
        </button>
      </div>
      <p className="footnote">{t("Everything is stored only on this phone, so back up to a file now and then. Progress photos stay on this phone and aren't included in backups.")}</p>
      </div>
    </Sheet>
  );
}

/** If the app has hit errors, a report of them (kept only on this phone) to send to the developer. */
function ProblemReportRow() {
  useLanguage();
  const [count, setCount] = useState(() => readCrashLog().length);
  if (!count) return null;
  return (
    <div className="group" style={{ marginTop: 12 }} data-testid="problem-report">
      <button
        className="row with-icon"
        onClick={async () => {
          try {
            await shareFile(exportName("txt").replace("Forge-", "Forge-problems-"), new Blob([crashReport()], { type: "text/plain" }), t("Forge problem report"));
          } catch (e) {
            if ((e as Error).name !== "AbortError") showToast(t("Couldn't export: {msg}", { msg: (e as Error).message }));
          }
        }}
      >
        <div className="icon-tile" style={{ background: "var(--orange)" }}>
          <Bug size={17} />
        </div>
        <div className="row-main">
          <div className="row-title">{t("Send a problem report")}</div>
          <div className="row-sub">{count === 1 ? t("1 error was recorded on this phone") : t("{n} errors were recorded on this phone", { n: count })}</div>
        </div>
      </button>
      <button
        className="row"
        onClick={() => {
          clearCrashLog();
          setCount(0);
        }}
      >
        <span className="row-main link">{t("Clear the report")}</span>
      </button>
    </div>
  );
}

// ── Onboarding ─────────────────────────────────────────

/** Training days a week to start with, by experience (until the person picks their own). */
const DAYS_FOR: Record<P["experience"], number> = { beginner: 3, intermediate: 4, advanced: 5 };

export function Onboarding() {
  useLanguage();
  const stored = useStore((s) => s.profile);
  // Adding a family member: skip the welcome page, and offer a way back.
  const adding = useStore((s) => s.people.length > 0);
  // Someone new starts with blank numbers (not a made-up 25-year-old), so their targets are really theirs.
  const [p, setP] = useState<P>(() => (stored.onboarded ? { ...stored } : { ...stored, age: 0, heightCm: 0, weightKg: 0, trainingDays: DAYS_FOR[stored.experience] ?? 3 }));
  const [sexPicked, setSexPicked] = useState(!!stored.onboarded);
  const [activityPicked, setActivityPicked] = useState(!!stored.onboarded);
  const [goalPicked, setGoalPicked] = useState(!!stored.onboarded);
  const [daysTouched, setDaysTouched] = useState(!!stored.onboarded);
  const [step, setStep] = useState(0);
  const [lastPeriod, setLastPeriod] = useState("");
  const personId = useStore((s) => s.personId);
  const restoreInput = useRef<HTMLInputElement>(null);
  const set = (x: Partial<P>) => setP((o) => ({ ...o, ...x }));
  const within = (v: number, [lo, hi]: [number, number]) => v >= lo && v <= hi;
  const valid = sexPicked && within(p.age, AGE) && within(p.heightCm, HEIGHT) && within(p.weightKg, WEIGHT);
  const missing = [!sexPicked && "sex", !within(p.age, AGE) && "age", !within(p.heightCm, HEIGHT) && "height", !within(p.weightKg, WEIGHT) && "weight"].filter(Boolean) as string[];

  const steps = [
    {
      title: t("About you"),
      sub: t("Used to calculate how many calories your body needs."),
      body: (
        <>
          <PhotoPicker id={personId} name={p.name} photo={p.photo} onChange={(photo) => set({ photo })} />
          <ProfileFields
            p={p}
            set={(x) => {
              if (x.sex) setSexPicked(true);
              set(x);
            }}
            draft
            sexPicked={sexPicked}
          />
          {missing.length > 0 && (
            <p className="footnote" data-testid="about-missing">
              {t("Fill in your sex, age, height and weight to continue. They set your calorie and protein targets.")}
            </p>
          )}
          {p.sex === "female" && (
            <>
              <div className="group" style={{ marginTop: 12 }}>
                <div className="field">
                  <label>{t("Track my period?")}</label>
                  <Switch checked={p.cycle.on} onChange={(on) => set({ cycle: { ...p.cycle, on } })} label={t("Track my period?")} />
                </div>
                {p.cycle.on && (
                  <div className="field">
                    <label htmlFor="ob-period">{t("First day of your last period")}</label>
                    <input id="ob-period" type="date" value={lastPeriod} max={todayKey()} onChange={(e) => setLastPeriod(e.target.value)} style={{ width: "auto", minWidth: 140, flex: "none" }} />
                  </div>
                )}
              </div>
              <p className="footnote">{t("Optional. See your cycle phase with training and food tips, and get a reminder before your period. You can change this in Profile.")}</p>
            </>
          )}
        </>
      ),
      ok: valid,
    },
    {
      title: t("Your goal"),
      sub: t("You can change this any time."),
      // Nothing picked for someone new: the goal sets the calorie target, so it's their call.
      body: (
        <>
          <OptionList
            options={GOALS}
            value={goalPicked ? p.goal : ("" as P["goal"])}
            onChange={(goal) => {
              setGoalPicked(true);
              set({ goal });
            }}
          />
          {goalPicked && <GoalWeightField p={p} set={set} />}
        </>
      ),
      ok: goalPicked,
    },
    {
      title: t("How active are you?"),
      sub: t("Outside of the workouts you'll log here."),
      // Nothing picked for someone new: most people keep a default, and this one sets the calorie target.
      body: (
        <>
          <OptionList
            options={ACTIVITY}
            value={activityPicked ? p.activity : (-1 as P["activity"])}
            onChange={(activity) => {
              setActivityPicked(true);
              set({ activity });
            }}
          />
          <p className="footnote">{t("Not sure? If you sit most of the day and go to the gym a few times a week, pick Lightly active. Workouts you log are added on top.")}</p>
        </>
      ),
      ok: activityPicked,
    },
    {
      title: t("Training"),
      sub: t("So we can build the right split for you."),
      body: (
        <>
          <OptionList
            options={[
              { value: "beginner", label: "New to the gym", sub: "Less than a year of consistent training", icon: User, color: "var(--teal)" },
              { value: "intermediate", label: "Intermediate", sub: "1–3 years", icon: Dumbbell, color: "var(--blue)" },
              { value: "advanced", label: "Advanced", sub: "3+ years, know your lifts", icon: Flame, color: "var(--pink)" },
            ]}
            value={p.experience}
            onChange={(experience) =>
              // Until the days are changed by hand, they follow experience: someone new to the gym
              // starts on 3 full-body days, not a 4-day upper/lower split.
              set(daysTouched ? { experience: experience as P["experience"] } : { experience: experience as P["experience"], trainingDays: DAYS_FOR[experience as P["experience"]] })
            }
          />
          <div className="group" style={{ marginTop: 14 }}>
            <div className="field">
              <label>{t("Days per week")}</label>
              <Stepper
                value={p.trainingDays}
                min={2}
                max={6}
                onChange={(trainingDays) => {
                  setDaysTouched(true);
                  set({ trainingDays });
                }}
              />
            </div>
          </div>
          <div className="section-header">{t("Diet")}</div>
          <div className="chips">
            {DIETS.map((d) => (
              <button key={d.value} className={`chip ${p.diet === d.value ? "active" : ""}`} onClick={() => set({ diet: d.value })}>
                {t(d.label)}
              </button>
            ))}
          </div>
        </>
      ),
      ok: true,
    },
  ];
  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="onboard">
      {adding && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <strong>{t("New person")}</strong>
          <button className="btn small secondary" style={{ width: "auto" }} onClick={actions.cancelNewPerson}>
            {t("Cancel")}
          </button>
        </div>
      )}
      <div style={{ display: "flex", gap: 6, marginBottom: 24 }}>
        {steps.map((_, i) => (
          <div key={i} className="bar" style={{ flex: 1, height: 4 }}>
            <motion.div style={{ background: "var(--blue)" }} animate={{ scaleX: i <= step ? 1 : 0 }} transition={SPRING} />
          </div>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={SPRING}
          style={{ flex: 1 }}
        >
          <h1 className="large-title">{s.title}</h1>
          <p className="subtitle">{s.sub}</p>
          {s.body}
          {step === 0 && !adding && (
            // New phone? Bring everything back instead of starting over.
            <p style={{ textAlign: "center", margin: "18px 0 0", fontSize: 15 }}>
              <span className="muted">{t("Have a backup?")} </span>
              <button className="link bold tap" onClick={() => restoreInput.current?.click()}>
                {t("Restore it")}
              </button>
              <input
                ref={restoreInput}
                type="file"
                accept="application/json,.json"
                hidden
                aria-label={t("Backup file")}
                onChange={(e) => {
                  void restoreBackup(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </p>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="btn-row" style={{ marginTop: 24 }}>
        {step > 0 && (
          <button className="btn secondary" style={{ width: 110, flex: "none" }} onClick={() => setStep(step - 1)}>
            {t("Back")}
          </button>
        )}
        <button
          className="btn"
          disabled={!s.ok}
          onClick={() => {
            if (last) {
              // Cycle tracking only applies to women; the last period date is optional.
              const cycleOn = p.sex === "female" && p.cycle.on;
              // Someone new starts with a shorter Today: the meal idea card is off until they turn it on.
              if (!stored.onboarded && !getState().todayLayout) actions.setTodayLayout({ order: [], hidden: ["ideas"] });
              actions.updateProfile({ ...p, cycle: { ...p.cycle, on: cycleOn }, onboarded: true });
              if (cycleOn && lastPeriod) actions.logPeriod(lastPeriod);
            }
            else setStep(step + 1);
          }}
        >
          {last ? t("Build my plan") : t("Continue")}
        </button>
      </div>
    </div>
  );
}

/** Forge's two looks, as swatches: Volt (lime on ink) and Ember (orange on charcoal). */
function LookPicker() {
  useLanguage();
  const look = useStore((s) => s.look) ?? "volt";
  const looks = [
    { id: "volt" as const, name: t("Volt"), sub: t("Lime on ink"), colors: ["#070a12", "#121726", "#c6ff3d"] },
    { id: "ember" as const, name: t("Ember"), sub: t("Orange on charcoal"), colors: ["#0b0b0d", "#18181b", "#ff5a1f"] },
  ];
  return (
    <div className="look-picker" role="radiogroup" aria-label={t("Look")} data-testid="look-picker">
      {looks.map((l) => (
        <button key={l.id} role="radio" aria-checked={look === l.id} className={`look-card${look === l.id ? " on" : ""}`} onClick={() => actions.setLook(l.id)}>
          <span className="look-swatch" aria-hidden style={{ background: `linear-gradient(135deg, ${l.colors[0]}, ${l.colors[1]})` }}>
            <i style={{ background: l.colors[2] }} />
            <i style={{ background: l.colors[2], opacity: 0.55 }} />
          </span>
          <span className="look-text">
            <span className="row-title">{l.name}</span>
            <span className="row-sub">{l.sub}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

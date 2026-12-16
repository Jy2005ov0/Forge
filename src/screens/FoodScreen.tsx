import { memo, useDeferredValue, useEffect, useMemo, useState } from "react";
import { TabTip } from "../components/TabTip";
import { AlertTriangle, Barcode, ChevronDown, CookingPot, Globe, Mic, PencilLine, Plus, Search, Star, Trash2, UtensilsCrossed, X } from "lucide-react";
import { locale, t, useLanguage } from "../i18n";
import { foodConflicts, hasRestrictions } from "../lib/allergens";
import { useUsda, useWorldFoods } from "../lib/usda";
import type { SheetKind } from "../App";
import { FOODS, FOOD_CATEGORIES } from "../data/foods";
import { defaultMeal, mealLabel, mealOptions, pickMeal, searchOnline } from "../lib/api";
import { mealBudgets, mealIdeas, mealShare, type IdeaContext } from "../lib/ideas";
import { useDayBudget } from "../lib/dayBudget";
import { VoiceLogSheet } from "../components/QuickLog";
import { plural } from "../lib/fitness";
import { healthReport, isWholeProduce, round, scale, searchFoods, sum } from "../lib/nutrition";
import { actions, todayKey, useStore } from "../lib/store";
import type { CustomMeal, Food, MealType } from "../lib/types";
import { FoodSheet } from "../components/FoodSheet";
import { CustomFoodSheet, MealBuilder, RecipeBuilder } from "../components/MealBuilder";
import { Empty, GRADE_COLORS, GRADE_TEXT, haptic, showToast, useShowMore } from "../components/ui";
import { FoodIcon, MealIcon } from "../components/FoodIcon";

type View = "recent" | "favorites" | "meals" | "mine" | "browse";

/** One food in a list. Memoised: its grade and warnings only change when the food or the person's diet does. */
const FoodRow = memo(function FoodRow({ f, onClick }: { f: Food; onClick: (f: Food) => void }) {
  const profile = useStore((st) => st.profile);
  const avoid = foodConflicts(f, profile);
  const s = f.servings[0];
  const kcal = round((f.per100.kcal * s.grams) / 100);
  const grade = healthReport(scale(f.per100, s.grams), { intrinsicSugar: isWholeProduce(f) }).grade;
  // One tap logs the usual serving to the meal being added to, with Undo.
  const quickLog = () => {
    const meal = defaultMeal();
    const ids = actions.addLog([{ date: todayKey(), meal, name: f.name, grams: s.grams, nutrients: scale(f.per100, s.grams), source: f.source }]);
    actions.touchRecent(f.id);
    haptic("success");
    showToast(`${f.name} → ${mealLabel(meal)} · ${kcal} kcal`, { label: t("Undo"), run: () => actions.removeLogs(ids) });
  };
  return (
    <div className="row food-row">
      <button className="row-main food-row-main" onClick={() => onClick(f)}>
        <FoodIcon name={f.name} category={f.category} />
        <span className="row-main">
          <span className="row-title">{f.name}</span>
          <span className="row-sub">
            {f.brand ? `${f.brand} · ` : ""}
            {f.dataset === "usda" ? "USDA · " : ""}
            {s.label} · {kcal} kcal
          </span>
        </span>
        {avoid.length > 0 && (
          <span className="avoid-flag" role="img" aria-label={avoid.map((c) => c.text).join(". ")} title={avoid.map((c) => c.text).join(" · ")}>
            <AlertTriangle size={15} />
          </span>
        )}
        <span className="grade-chip" style={{ background: GRADE_COLORS[grade], color: GRADE_TEXT[grade] }}>
          {grade}
        </span>
      </button>
      <button className="food-quick" onClick={quickLog} aria-label={t("Log {name}", { name: `${f.name} · ${s.label}` })}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
});

/** Dishes that fit the calories left for the meal being added to. Tap one to see it and log it. */
function FitsIdeas({ meal, budget, onOpen }: { meal: MealType; budget: ReturnType<typeof useDayBudget>; onOpen: (f: Food) => void }) {
  const profile = useStore((s) => s.profile);
  const log = useStore((s) => s.log);
  const prefs = useStore((s) => s.mealPrefs);
  const hour = new Date().getHours();
  const left = Math.max(0, Math.round(budget.left / 50) * 50);
  const { kcal, ideas } = useMemo(() => {
    if (!prefs.on || left < 150) return { kcal: 0, ideas: [] };
    const ctx: IdeaContext = { profile, targets: budget.targets, log, today: budget.today, burned: budget.burned, prefs, minutes: hour * 60 };
    // This meal's share of what's left, with the day's other meals still to come; not the whole day.
    const b = mealBudgets(ctx, ["breakfast", "lunch", "dinner", "snack"]).find((x) => x.meal === meal);
    const inMeal = log.filter((e) => e.date === budget.today && e.meal === meal).reduce((a, e) => a + e.nutrients.kcal, 0);
    const share = b?.kcal ?? budget.target * mealShare(profile.fasting, meal) - inMeal;
    const kcal = Math.round(Math.min(left, Math.max(meal === "snack" ? 150 : 250, share)) / 10) * 10;
    // Never suggest a plate well over that.
    const ideas = mealIdeas(ctx, meal, { kcal, protein: b?.protein ?? 25 }, [], 6).filter((i) => sum(i.items.map((x) => x.nutrients)).kcal <= kcal * 1.15).slice(0, 4);
    return { kcal, ideas };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meal, left, prefs, profile, budget.today, hour]);
  if (!ideas.length) return null;
  return (
    <>
      <div className="section-header today-section">{t("Ideas for {meal} · about {n} kcal", { meal: mealLabel(meal).toLowerCase(), n: kcal })}</div>
      <div className="fits-row" data-testid="fits-ideas">
        {ideas.map((idea) => {
          const total = sum(idea.items.map((i) => i.nutrients));
          const main = idea.items[0].food;
          return (
            <button key={idea.key} className="card fits-card pressable" onClick={() => onOpen(main)}>
              <FoodIcon name={main.name} category={main.category} size={36} />
              <span className="fits-name">{idea.key}</span>
              <span className="fits-sub tabular">
                {round(total.kcal)} kcal · {t("{p} g protein", { p: round(total.protein) })}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

export function FoodScreen({ openSheet }: { openSheet: (k: SheetKind) => void }) {
  useLanguage();
  const profile = useStore((s) => s.profile);
  const [hideAvoid, setHideAvoid] = useState(true);
  const restricted = hasRestrictions(profile);
  /** Leave out foods the person can't or won't eat, unless they choose to see them. */
  // Foods the person created themselves are never hidden — they know what's in them.
  const fits = (list: Food[]) => (restricted && hideAvoid ? list.filter((f) => f.source === "custom" || foodConflicts(f, profile).length === 0) : list);
  const customFoods = useStore((s) => s.customFoods);
  const customMeals = useStore((s) => s.customMeals);
  const recentIds = useStore((s) => s.recentFoodIds);
  const [q, setQ] = useState("");
  const [view, setView] = useState<View>("recent");
  const [category, setCategory] = useState(FOOD_CATEGORIES[0]);
  const [selected, setSelected] = useState<Food | null>(null);
  const [recipe, setRecipe] = useState(false);
  const [builder, setBuilder] = useState<{ open: boolean; meal: CustomMeal | null }>({ open: false, meal: null });
  const [newFood, setNewFood] = useState(false);
  const [voice, setVoice] = useState(false);
  const [meal, setMeal] = useState<MealType>(() => defaultMeal());
  const budget = useDayBudget();
  const [online, setOnline] = useState<{ loading: boolean; items: Food[]; error?: string }>({ loading: false, items: [] });

  const usda = useUsda();
  const world = useWorldFoods();
  const savedList = useStore((s) => s.savedProducts);
  // Products scanned before are searchable too, even offline.
  const all = useMemo(() => [...customFoods, ...savedList, ...FOODS, ...world], [customFoods, savedList, world]);
  const favorites = useStore((s) => s.favorites);
  const savedProducts = savedList;
  const byId = useMemo(() => new Map([...savedProducts, ...favorites, ...all, ...usda].map((f) => [f.id, f])), [all, usda, favorites, savedProducts]);
  // Results catch up with the search box a moment later, so typing never stutters.
  const query = useDeferredValue(q);
  const allLocal = useMemo(() => (query.trim() ? searchFoods(all, query) : []), [all, query]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const local = useMemo(() => fits(allLocal), [allLocal, restricted, hideAvoid, profile.allergies, profile.diet]);
  const [localShown, localMore] = useShowMore(local);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const browse = useMemo(() => fits([...FOODS, ...world].filter((f) => f.category === category)), [category, world, restricted, hideAvoid, profile.allergies, profile.diet]);
  const [browseShown, browseMore] = useShowMore(browse);
  // The USDA reference database (~8,800 foods) gets its own section so it doesn't crowd out dishes.
  const allUsda = useMemo(() => (query.trim().length >= 2 ? searchFoods(usda, query, 40) : []), [usda, query]);
  const usdaHits = fits(allUsda);
  const hiddenCount = allLocal.length - local.length + allUsda.length - usdaHits.length;

  useEffect(() => {
    const term = q.trim();
    if (term.length < 3) {
      setOnline({ loading: false, items: [] });
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setOnline((o) => ({ ...o, loading: true, error: undefined }));
      searchOnline(term, ctrl.signal)
        .then((items) => setOnline({ loading: false, items }))
        .catch((e: Error) => {
          if (e.name !== "AbortError") setOnline({ loading: false, items: [], error: t("Online search unavailable right now.") });
        });
    }, 450);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  const recent = recentIds.map((id) => byId.get(id)).filter((f): f is Food => !!f);

  const logMeal = (m: CustomMeal) => {
    const meal = defaultMeal();
    actions.addLog(
      m.items.map((i) => ({ date: todayKey(), meal, name: i.name, grams: i.grams, nutrients: scale(i.per100, i.grams), source: "custom" as const })),
    );
    const kcal = sum(m.items.map((i) => scale(i.per100, i.grams))).kcal;
    haptic();
    showToast(`${m.name} → ${mealLabel(meal)} · ${round(kcal)} kcal`);
  };

  return (
    <div className="screen">
      <div className="today-top">
        <p className="today-date">
          {mealLabel(meal)} · {budget.left >= 0 ? t("{n} kcal left", { n: round(budget.left) }) : t("{n} kcal over", { n: round(-budget.left) })}
        </p>
      </div>
      <div className="title-line">
        <h1 className="large-title">{t("Food")}</h1>
        {/* The meal new foods go to: the time of day picks it, or choose another. */}
        <label className="pill meal-pick">
          <MealIcon meal={meal} ramadan={profile.fasting === "ramadan"} />
          <span className="meal-pick-name" aria-hidden>
            {mealLabel(meal)}
          </span>
          <select
            value={meal}
            aria-label={t("Add foods to")}
            onChange={(e) => {
              pickMeal(e.target.value as MealType);
              setMeal(e.target.value as MealType);
              haptic();
            }}
          >
            {mealOptions().map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDown size={15} aria-hidden />
        </label>
      </div>
      <p className="subtitle screen-intro">{t("{foods} foods from {groups} cuisines and groups, plus millions of packaged products online.", { foods: (FOODS.length + world.length + usda.length).toLocaleString(locale()), groups: FOOD_CATEGORIES.length })}</p>
      <TabTip tab="food" />
      <div className="food-search-row">
        <div className="search" data-tour="food-search">
          <Search size={18} />
          <input
            placeholder={t("Search nasi lemak, chicken breast, Milo…")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            enterKeyHint="search"
            aria-label={t("Search foods")}
          />
          {q && (
            <button className="search-clear" onClick={() => setQ("")} aria-label={t("Clear search")}>
              <X size={17} />
            </button>
          )}
        </div>
        <button className="food-scan pressable" onClick={() => openSheet("barcode")} aria-label={t("Barcode")}>
          <Barcode size={20} aria-hidden />
        </button>
      </div>
      {!q && (
        <>
          <div className="food-tools" data-tour="food-tools">
            <button className="card food-tool pressable" onClick={() => setVoice(true)}>
              <span className="food-tool-ic"><Mic size={18} aria-hidden /></span>
              {t("Say it")}
            </button>
            <button className="card food-tool pressable" onClick={() => setBuilder({ open: true, meal: null })}>
              <span className="food-tool-ic"><UtensilsCrossed size={18} aria-hidden /></span>
              {t("Build meal")}
            </button>
            <button className="card food-tool pressable" onClick={() => setRecipe(true)} data-testid="recipe-tile">
              <span className="food-tool-ic"><CookingPot size={18} aria-hidden /></span>
              {t("Recipe")}
            </button>
            <button className="card food-tool pressable" onClick={() => setNewFood(true)}>
              <span className="food-tool-ic"><PencilLine size={18} aria-hidden /></span>
              {t("New food")}
            </button>
          </div>
          <FitsIdeas meal={meal} budget={budget} onOpen={setSelected} />
          <div style={{ marginTop: 20 }} data-tour="food-lists">
            {/* Full-size tabs that scroll sideways, instead of five squeezed into one bar. */}
            <div className="list-tabs" role="tablist" aria-label={t("Food lists")}>
              {(
                [
                  { value: "recent", label: t("Recent") },
                  { value: "favorites", label: t("Favourites"), icon: <Star size={15} aria-hidden /> },
                  { value: "meals", label: t("My Meals") },
                  { value: "mine", label: t("My Foods") },
                  { value: "browse", label: t("Browse") },
                ] as const
              ).map((o) => (
                <button key={o.value} role="tab" aria-selected={view === o.value} className={view === o.value ? "active" : ""} onClick={() => setView(o.value)}>
                  {"icon" in o && o.icon}
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {view === "recent" && (
            <div className="group" style={{ marginTop: 12 }}>
              {recent.length ? (
                recent.map((f) => <FoodRow key={f.id} f={f} onClick={setSelected} />)
              ) : (
                <Empty icon={<Search size={28} />}>{t("Foods you log will show up here for one-tap adding.")}</Empty>
              )}
            </div>
          )}

          {view === "favorites" && (
            <div className="group" style={{ marginTop: 12 }} data-testid="favorites">
              {favorites.length ? (
                favorites.map((f) => <FoodRow key={f.id} f={f} onClick={setSelected} />)
              ) : (
                <Empty icon={<Star size={28} />}>{t("Tap the star on any food to keep it here for one-tap logging.")}</Empty>
              )}
            </div>
          )}

          {view === "meals" && (
            <>
              <div className="group" style={{ marginTop: 12 }}>
                {customMeals.length ? (
                  customMeals.map((m) => {
                    const kcal = sum(m.items.map((i) => scale(i.per100, i.grams))).kcal;
                    return (
                      <div className="row" key={m.id}>
                        <button className="row-main pressable" style={{ textAlign: "left" }} onClick={() => setBuilder({ open: true, meal: m })}>
                          <div className="row-title">{m.name}</div>
                          <div className="row-sub">
                            {plural(m.items.length, "item")} · {round(kcal)} kcal
                          </div>
                        </button>
                        <button className="btn small tinted" onClick={() => logMeal(m)}>
                          <Plus size={15} /> {t("Log")}
                        </button>
                        <button
                          className="icon-btn"
                          aria-label={t("Delete {name}", { name: m.name })}
                          onClick={() => {
                            actions.deleteCustomMeal(m.id);
                            showToast(t("Deleted {name}", { name: m.name }), { label: t("Undo"), run: () => actions.saveCustomMeal(m) });
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <Empty icon={<UtensilsCrossed size={28} />}>{t("Build a meal from any foods and quantities, then save it to log it again in one tap.")}</Empty>
                )}
              </div>
              <div className="spacer" />
              <button className="btn tinted" onClick={() => setBuilder({ open: true, meal: null })}>
                <Plus size={18} /> {t("Build a meal")}
              </button>
            </>
          )}

          {view === "mine" && (
            <>
              <div className="group" style={{ marginTop: 12 }}>
                {customFoods.length || savedProducts.length ? (
                  [...customFoods, ...savedProducts].map((f) => <FoodRow key={f.id} f={f} onClick={setSelected} />)
                ) : (
                  <Empty icon={<PencilLine size={28} />}>{t("Add your own foods or recipes with their nutrition label.")}</Empty>
                )}
              </div>
              <div className="spacer" />
              <button className="btn tinted" onClick={() => setNewFood(true)}>
                <Plus size={18} /> {t("New food")}
              </button>
            </>
          )}

          {view === "browse" && (
            <>
              <div className="chips" style={{ marginTop: 12 }}>
                {FOOD_CATEGORIES.map((c) => (
                  <button key={c} className={`chip ${c === category ? "active" : ""}`} onClick={() => setCategory(c)}>
                    {t(c)}
                  </button>
                ))}
              </div>
              <div className="group" style={{ marginTop: 10 }}>
                {browseShown.map((f) => (
                  <FoodRow key={f.id} f={f} onClick={setSelected} />
                ))}
                {browseMore}
              </div>
            </>
          )}
        </>
      )}

      {restricted && (
        <button className={`chip avoid-toggle ${hideAvoid ? "active" : ""}`} aria-pressed={hideAvoid} onClick={() => setHideAvoid((v) => !v)}>
          <AlertTriangle size={14} /> {hideAvoid ? t("Hiding foods you avoid") : t("Showing all foods")}
          {hideAvoid && q && hiddenCount > 0 ? ` · ${hiddenCount}` : ""}
        </button>
      )}

      {q && (
        <>
          <div className="section-header">
            {t("Foods")} · {local.length}
          </div>
          <div className="group">
            {local.length ? (
              <>
                {localShown.map((f) => (
                  <FoodRow key={f.id} f={f} onClick={setSelected} />
                ))}
                {localMore}
              </>
            ) : (
              <div className="row muted" style={{ fontSize: 15 }}>
                {t("No built-in matches")}
              </div>
            )}
          </div>

          {usdaHits.length > 0 && (
            <>
              <div className="section-header">
                {t("USDA food database")} · {usdaHits.length}
              </div>
              <div className="group" data-testid="usda-results">
                {usdaHits.map((f) => (
                  <FoodRow key={f.id} f={f} onClick={setSelected} />
                ))}
              </div>
            </>
          )}

          {q.trim().length >= 3 && (
            <>
              <div className="section-header">
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Globe size={13} /> {t("Packaged products · Open Food Facts")}
                </span>
                {online.loading && <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />}
              </div>
              <div className="group">
                {fits(online.items).map((f) => (
                  <FoodRow key={f.id} f={f} onClick={setSelected} />
                ))}
                {!online.loading && online.items.length === 0 && (
                  <div className="row muted" style={{ fontSize: 15 }}>
                    {online.error ?? t("No packaged products found")}
                  </div>
                )}
              </div>
            </>
          )}
          <p className="footnote">
            {t("Can't find it?")}{" "}
            <button className="link" onClick={() => setNewFood(true)}>
              {t("Create a custom food")}
            </button>{" "}
            {t("or")}{" "}
            <button className="link" onClick={() => openSheet("barcode")}>
              {t("scan its barcode")}
            </button>
            .
          </p>
        </>
      )}

      <FoodSheet food={selected} onClose={() => setSelected(null)} />
      <MealBuilder open={builder.open} initial={builder.meal} onClose={() => setBuilder({ open: false, meal: null })} />
      <CustomFoodSheet open={newFood} onClose={() => setNewFood(false)} />
      <RecipeBuilder open={recipe} onClose={() => setRecipe(false)} />
      <VoiceLogSheet open={voice} onClose={() => setVoice(false)} />
    </div>
  );
}

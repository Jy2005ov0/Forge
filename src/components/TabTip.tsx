import { AnimatePresence, motion } from "motion/react";
import { Lightbulb, X } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { actions, getState, useStore } from "../lib/store";
import { SPRING } from "./ui";

const NONE: string[] = [];

const TIPS: Record<string, string> = {
  today: "Your day: calories left, water, meals and workouts.",
  food: "Search any food, scan a barcode or build your own meal.",
  train: "Clock in to start a workout, log your sets, and see which muscles have recovered.",
  plan: "Your training split, nutrition targets and meal planner.",
  profile: "Your body numbers, goal, stats and family members. Settings are under the gear at the top.",
};

/**
 * The first time each tab is opened, a small card offers a short guide to it, instead of one long
 * tour straight after setting up. Opening the guide or closing the card means it doesn't come back.
 */
let openGuide: (tab: string) => void = () => {};
/** App registers how a tip's "Show me" opens that tab's guide. */
export function onTipShow(fn: (tab: string) => void) {
  openGuide = fn;
}
const onShow = (tab: string) => openGuide(tab);

/** How many times each tip had shown before this launch (read once, so a tip doesn't vanish mid-visit). */
let before: Record<string, number> | null = null;
const countedNow = new Set<string>();
/** App calls this whenever a tab is opened: each launch counts once towards a tip's three showings. */
export function noteTabVisit(tab: string) {
  const s = getState();
  before ??= { ...(s.tipShows ?? {}) };
  if (countedNow.has(tab) || s.tourDone || (s.tipsSeen ?? []).includes(tab) || !TIPS[tab]) return;
  countedNow.add(tab);
  actions.countTip(tab);
}
const MAX_SHOWS = 3;

/**
 * Sits in the page under the title (not over it), so nothing on screen is covered: one compact
 * line, "Show me" for the tab's guide and ✕ to close. It stops on its own after three visits.
 */
export function TabTip({ tab }: { tab: string }) {
  useLanguage();
  const tourDone = useStore((s) => s.tourDone);
  // A fixed empty list: a new [] on every read would make the store re-render forever.
  const seen = useStore((s) => s.tipsSeen ?? NONE);
  const shown = (before ?? getState().tipShows ?? {})[tab] ?? 0;
  const show = !tourDone && !seen.includes(tab) && !!TIPS[tab] && shown < MAX_SHOWS;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key={tab}
          className="tab-tip"
          role="note"
          data-testid="tab-tip"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={SPRING}
        >
          <span className="tab-tip-icon" aria-hidden>
            <Lightbulb size={15} />
          </span>
          <p className="tab-tip-text">
            <b>{t("New here?")}</b> {t(TIPS[tab])}
          </p>
          <button
            className="link bold tap tab-tip-show"
            onClick={() => {
              actions.seeTip(tab);
              onShow(tab);
            }}
          >
            {t("Show me")}
          </button>
          <button className="icon-btn" data-testid="tab-tip-close" aria-label={t("Close tip")} onClick={() => actions.seeTip(tab)}>
            <X size={16} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

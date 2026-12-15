import { AnimatePresence, motion } from "motion/react";
import { Lightbulb, X } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { actions, useStore } from "../lib/store";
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

/** Sits in the page under the title (not over it), so nothing on screen is covered. */
export function TabTip({ tab }: { tab: string }) {
  useLanguage();
  const tourDone = useStore((s) => s.tourDone);
  // A fixed empty list: a new [] on every read would make the store re-render forever.
  const seen = useStore((s) => s.tipsSeen ?? NONE);
  const show = !tourDone && !seen.includes(tab) && !!TIPS[tab];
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
            <Lightbulb size={17} />
          </span>
          <div className="tab-tip-text">
            <div style={{ fontWeight: 700 }}>{t("New here?")}</div>
            <div className="row-sub" style={{ whiteSpace: "normal" }}>
              {t(TIPS[tab])}
            </div>
            <div className="tab-tip-actions">
              <button
                className="btn small"
                onClick={() => {
                  actions.seeTip(tab);
                  onShow(tab);
                }}
              >
                {t("Show me")}
              </button>
              <button className="link bold tap" onClick={() => actions.seeTip(tab)}>
                {t("Not now")}
              </button>
            </div>
          </div>
          <button className="icon-btn" data-testid="tab-tip-close" aria-label={t("Close tip")} onClick={() => actions.seeTip(tab)}>
            <X size={16} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

import { ArrowDown, ArrowUp } from "lucide-react";
import { t, useLanguage } from "../i18n";
import { actions, useStore } from "../lib/store";
import { Sheet, Switch } from "./ui";

export type TodayBlock = "water" | "checkin" | "log" | "ideas" | "body" | "limits" | "meals" | "workouts";

/** Today's cards below the calorie summary, in their usual order. */
export const TODAY_BLOCKS: { id: TodayBlock; label: string; sub: string; fixed?: boolean }[] = [
  { id: "water", label: "Water and progress", sub: "Glasses of water, weight and the weekly report" },
  { id: "checkin", label: "Daily check-in", sub: "Sleep, mood and energy" },
  { id: "log", label: "Log food bar", sub: "Search, barcode, say it, quick add", fixed: true },
  { id: "ideas", label: "Meal idea", sub: "A meal that fits what's left today, and supplements" },
  { id: "body", label: "Body check", sub: "BMI and what to train and eat" },
  { id: "limits", label: "Today's limits", sub: "Sugar, saturated fat, sodium and fibre" },
  { id: "meals", label: "Meals", sub: "Breakfast, lunch, dinner and snacks", fixed: true },
  { id: "workouts", label: "Workouts", sub: "Today's workouts" },
];
const IDS = TODAY_BLOCKS.map((b) => b.id);

type Layout = { order: string[]; hidden: string[] } | undefined;

/** The person's order (cards added later go in their usual place), without the hidden ones. */
export function todayOrder(layout: Layout, withHidden = false): TodayBlock[] {
  const saved = (layout?.order ?? []).filter((id): id is TodayBlock => IDS.includes(id as TodayBlock));
  const order = [...saved];
  IDS.forEach((id, i) => {
    if (order.includes(id)) return;
    // Put a missing card after the one it usually follows.
    const before = IDS.slice(0, i).reverse().find((x) => order.includes(x));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
  });
  const fixed = new Set(TODAY_BLOCKS.filter((b) => b.fixed).map((b) => b.id));
  return withHidden ? order : order.filter((id) => fixed.has(id) || !layout?.hidden.includes(id));
}

export function TodayLayoutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  const layout = useStore((s) => s.todayLayout);
  const order = todayOrder(layout, true);
  const hidden = layout?.hidden ?? [];
  const save = (o: string[], h: string[]) => actions.setTodayLayout({ order: o, hidden: h });
  const move = (i: number, by: number) => {
    const o = [...order];
    const [x] = o.splice(i, 1);
    o.splice(i + by, 0, x);
    save(o, hidden);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("Edit Today")}
      left={
        <button className="link" onClick={() => save([...IDS], [])} disabled={!layout}>
          {t("Reset")}
        </button>
      }
    >
      <p className="footnote" style={{ marginTop: 0 }}>
        {t("Turn off the cards you don't need and move the ones you use most to the top. The calorie summary always stays first.")}
      </p>
      <div className="group" data-testid="today-layout">
        {order.map((id, i) => {
          const b = TODAY_BLOCKS.find((x) => x.id === id)!;
          const on = b.fixed || !hidden.includes(id);
          return (
            <div className="row today-layout-row" key={id}>
              <div className="row-main">
                <div className="row-title" style={{ opacity: on ? 1 : 0.5 }}>
                  {t(b.label)}
                </div>
                <div className="row-sub">{t(b.sub)}</div>
              </div>
              <button className="icon-btn" aria-label={t("Move {name} up", { name: t(b.label) })} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={16} />
              </button>
              <button className="icon-btn" aria-label={t("Move {name} down", { name: t(b.label) })} disabled={i === order.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={16} />
              </button>
              {b.fixed ? (
                <span className="today-layout-fixed muted">{t("Always on")}</span>
              ) : (
                <Switch checked={on} onChange={(v) => save(order, v ? hidden.filter((x) => x !== id) : [...hidden, id])} label={t("Show {name}", { name: t(b.label) })} />
              )}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { t } from "../i18n";
import { dayOrderKey, type TrainingPlan } from "../lib/fitness";
import { actions } from "../lib/store";
import { haptic, showToast } from "./ui";

export interface WeekDay {
  key: string;
  letter: string;
  /** Long name of the weekday, for messages. */
  name: string;
  done: boolean;
  today: boolean;
  /** First letter of the planned workout, if one is planned and not done yet. */
  planned: string;
  label: string;
  /** Where the planned workout is in the plan's list of days (for swapping), or -1. */
  pos: number;
}

/**
 * This week, Monday to Sunday. A planned workout can be dragged onto another planned day to swap
 * the two (or moved with Alt + arrow keys). The new order is the same one the Plan tab keeps.
 */
export function WeekStrip({ days, plan }: { days: WeekDay[]; plan: TrainingPlan }) {
  const [drag, setDrag] = useState<{ from: number; dx: number; over: number | null } | null>(null);
  const start = useRef<{ x: number; y: number; from: number; id: number } | null>(null);
  const movable = days.filter((d) => d.pos >= 0);
  const canMove = movable.length >= 2;

  const swap = (a: number, b: number) => {
    if (a === b || a < 0 || b < 0) return;
    const order = plan.days.map((d) => d.index);
    [order[a], order[b]] = [order[b], order[a]];
    actions.setPlanOrder(dayOrderKey(plan.split, plan.days.length), order);
    haptic("success");
    const from = days.find((d) => d.pos === a)!;
    const to = days.find((d) => d.pos === b)!;
    showToast(t("{a} is now on {dayA}, {b} on {dayB}", { a: plan.days[a].title, dayA: to.name, b: plan.days[b].title, dayB: from.name }));
  };

  const strip = useRef<HTMLDivElement>(null);
  // The day column under the finger (the dragged circle itself follows the finger, so go by position).
  const dayAt = (x: number) => {
    const cols = Array.from(strip.current?.querySelectorAll<HTMLElement>(".week-day") ?? []);
    const col = cols.find((c) => {
      const r = c.getBoundingClientRect();
      return x >= r.left && x <= r.right;
    });
    const pos = col?.dataset.weekPos;
    return pos != null ? Number(pos) : null;
  };

  return (
    <>
      <div ref={strip} className={`week-strip${drag ? " dragging" : ""}`} data-testid="week-strip">
        {days.map((d) => {
          const draggable = canMove && d.pos >= 0;
          const isDragged = drag?.from === d.pos && d.pos >= 0;
          const isTarget = !!drag && drag.over === d.pos && d.pos >= 0 && d.pos !== drag.from;
          return (
            <div key={d.key} className="week-day" data-week-pos={d.pos >= 0 ? d.pos : undefined}>
              <span className="week-letter">{d.letter}</span>
              <span
                className={`week-dot${d.done ? " done" : d.planned ? " planned" : ""}${d.today ? " today" : ""}${draggable ? " movable" : ""}${isDragged ? " lifted" : ""}${isTarget ? " target" : ""}`}
                aria-label={draggable ? `${d.label}. ${t("Drag onto another workout day to swap them.")}` : d.label}
                role={draggable ? "button" : "img"}
                tabIndex={draggable ? 0 : undefined}
                aria-keyshortcuts={draggable ? "Alt+ArrowLeft Alt+ArrowRight" : undefined}
                data-testid={draggable ? "week-move" : undefined}
                // Its own sideways drag: not a swipe to the next tab.
                data-no-swipe={draggable ? "" : undefined}
                style={isDragged ? { transform: `translateX(${drag!.dx}px) scale(1.12)` } : undefined}
                onKeyDown={(e) => {
                  if (!draggable || !e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
                  e.preventDefault();
                  const i = movable.findIndex((m) => m.pos === d.pos);
                  const next = movable[i + (e.key === "ArrowLeft" ? -1 : 1)];
                  if (next) swap(d.pos, next.pos);
                }}
                onPointerDown={(e) => {
                  if (!draggable) return;
                  start.current = { x: e.clientX, y: e.clientY, from: d.pos, id: e.pointerId };
                }}
                onPointerMove={(e) => {
                  const s = start.current;
                  if (!s || s.id !== e.pointerId) return;
                  const dx = e.clientX - s.x;
                  if (!drag) {
                    // Sideways movement starts the drag; up and down still scroll the page.
                    if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return;
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    haptic("light");
                  }
                  setDrag({ from: s.from, dx, over: dayAt(e.clientX) });
                }}
                onPointerUp={() => {
                  if (drag && drag.over != null) swap(drag.from, drag.over);
                  start.current = null;
                  setDrag(null);
                }}
                onPointerCancel={() => {
                  start.current = null;
                  setDrag(null);
                }}
              >
                {d.done ? <Check size={15} aria-hidden /> : d.planned ? d.planned : "–"}
              </span>
            </div>
          );
        })}
      </div>
      {canMove && <p className="footnote week-hint">{t("Drag a workout onto another day to swap them.")}</p>}
    </>
  );
}

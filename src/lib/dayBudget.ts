import { useMemo } from "react";
import { cycleOf, cycleStatus } from "./cycle";
import { cycleKcal } from "./cycleCare";
import { sessionKcal } from "./fitness";
import { sum, targets } from "./nutrition";
import { stepKcal } from "./steps";
import { useStore, useTodayKey } from "./store";

/** Today's calorie budget as Today shows it: target (with the cycle's extra), eaten, burned and what's left. */
export function useDayBudget(now = Date.now()) {
  const today = useTodayKey();
  const profile = useStore((s) => s.profile);
  const log = useStore((s) => s.log);
  const sessions = useStore((s) => s.sessions);
  const periods = useStore((s) => s.periods);
  const steps = useStore((s) => s.days.find((d) => d.id === today)?.steps ?? 0);
  const eaten = useMemo(() => sum(log.filter((e) => e.date === today).map((e) => e.nutrients)), [log, today]);
  const base = targets(profile);
  const target = base.kcal + cycleKcal(cycleOf(profile).on ? profile.cycle : {}, cycleStatus(cycleOf(profile), periods, today));
  const walk = profile.stepsOn && profile.stepsInBudget ? stepKcal(steps, profile.weightKg) : 0;
  const burned =
    sessions.filter((s) => s.date === today).reduce((a, s) => a + (s.endedAt ? s.kcal : sessionKcal(s, profile.weightKg, now)), 0) + walk;
  return { today, target, eaten, burned, left: target - eaten.kcal + burned, targets: { ...base, kcal: target } };
}

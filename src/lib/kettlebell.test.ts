import { describe, expect, it } from "vitest";
import { goalById, goalWorkout, startGoal, totalWorkouts } from "./goals";
import { KB_COMPLEXES, kbDay, suggestKg } from "./kettlebell";
import { PATTERNS, kbBall, moveFor } from "./moveFigure";
import { exerciseIconKey } from "./exerciseIcon";
import { EXERCISE_BY_NAME, EXERCISES } from "../data/exercises";
import { markNextDone, nextSet } from "./setDone";
import type { WorkoutSession } from "./types";

const def = goalById("kb28")!;

describe("Kettlebell · 28 days", () => {
  it("uses only exercises in the library", () => {
    for (const c of KB_COMPLEXES) for (const m of c.moves) expect(EXERCISE_BY_NAME.get(m.name), m.name).toBeTruthy();
  });

  it("adds a move and a round each week and ends on the full power complex", () => {
    const total = totalWorkouts(def, 28);
    expect(total).toBe(20);
    expect(kbDay(0, total, 5)).toMatchObject({ rounds: 3, final: false });
    expect(kbDay(0, total, 5).moves).toHaveLength(5);
    expect(kbDay(5, total, 5).moves).toHaveLength(6);
    expect(kbDay(15, total, 5)).toMatchObject({ rounds: 5 });
    const last = kbDay(total - 1, total, 5);
    expect(last.final).toBe(true);
    expect(last.complex.id).toBe("power");
    expect(last.moves).toHaveLength(8);
    // Three complexes take turns.
    expect(new Set([0, 1, 2].map((i) => kbDay(i, total, 5).complex.id)).size).toBe(3);
  });

  it("builds a circuit: one group, the bell on every set, rest only after the last move", () => {
    const st = startGoal(def, 28, "2026-01-05", undefined, undefined, { kg: 16 });
    expect(st.kb).toEqual({ kg: 16 });
    const w = goalWorkout(def, st, 0);
    expect(w.exercises.every((e) => e.group === "A")).toBe(true);
    expect(w.exercises.every((e) => e.sets!.length === 3)).toBe(true);
    expect(w.exercises.slice(0, -1).every((e) => e.restSec === 0)).toBe(true);
    expect(w.exercises.at(-1)!.restSec).toBe(150);
    expect(w.exercises[0].sets![0].weightKg).toBe(16);
    // Push-ups (bodyweight) carry no weight.
    const final = goalWorkout(def, st, 19);
    expect(final.exercises.find((e) => e.name === "Push-up")!.sets![0].weightKg).toBe(0);
  });

  it("suggests a lighter bell for beginners", () => {
    expect(suggestKg({ sex: "female", experience: "beginner" })).toBe(8);
    expect(suggestKg({ sex: "male", experience: "intermediate" })).toBe(16);
    expect(suggestKg({ sex: "male", experience: "advanced" })).toBe(24);
  });

  it("goes round by round in a circuit when ticking sets from the watch", () => {
    const w = goalWorkout(def, startGoal(def, 28, "2026-01-05", undefined, undefined, { kg: 12 }), 0);
    let s: WorkoutSession = { id: "s", date: "2026-01-05", title: w.title, startedAt: 1, kcal: 0, exercises: w.exercises };
    const order: string[] = [];
    const rests: (number | null)[] = [];
    for (let i = 0; i < 6; i++) {
      const r = markNextDone(s)!;
      order.push(r.done.name);
      rests.push(r.restSec);
      s = r.session;
    }
    const names = w.exercises.map((e) => e.name);
    expect(order).toEqual([...names, names[0]]);
    expect(rests).toEqual([null, null, null, null, 150, null]);
    expect(nextSet(s)!.name).toBe(names[1]);
  });
});

describe("kettlebell animations", () => {
  const move = (n: string) => {
    const e = EXERCISE_BY_NAME.get(n)!;
    return moveFor(exerciseIconKey(e), e.kind, e.name, e.equipment);
  };
  it("gives each kettlebell move its own animation", () => {
    expect(move("Kettlebell swing")).toBe("kbSwing");
    expect(move("Turkish get-up")).toBe("kbGetUp");
    expect(move("Kettlebell halo")).toBe("kbHalo");
    expect(move("Kettlebell windmill")).toBe("kbWindmill");
    expect(move("Kettlebell snatch")).toBe("kbSnatch");
    expect(move("One-Arm Kettlebell Clean")).toBe("kbClean");
    expect(move("Alternating Hang Clean")).toBe("kbClean");
    expect(move("Kettlebell clean and press")).toBe("kbCleanPress");
    expect(move("Kettlebell thruster")).toBe("kbThruster");
    expect(move("Kettlebell goblet squat")).toBe("kbGoblet");
    expect(move("Kettlebell high pull")).toBe("kbHighPull");
    expect(move("Kettlebell floor press")).toBe("kbFloorPress");
    expect(move("Kettlebell overhead press")).toBe("kbPress");
    expect(move("Kettlebell Romanian deadlift")).toBe("kbDeadlift");
    expect(move("Kettlebell bent-over row")).toBe("kbRow");
    expect(move("Kettlebell front-rack reverse lunge")).toBe("kbLunge");
    expect(move("Suitcase carry")).toBe("kbCarry");
    // Barbell and dumbbell moves keep theirs.
    expect(move("Back squat")).not.toMatch(/^kb/);
    expect(move("Dumbbell Turkish get-up")).not.toBe("kbGetUp");
    expect(move("Dumbbell suitcase carry")).not.toBe("kbCarry");
    // Only kettlebell exercises, and ones already drawn as a swing, get the kettlebell moves.
    const odd = EXERCISES.filter((e) => e.equipment !== "Kettlebell" && exerciseIconKey(e) !== "kbSwing" && /^kb/.test(moveFor(exerciseIconKey(e), e.kind, e.name, e.equipment)));
    expect(odd.map((e) => e.name)).toEqual([]);
  });
  it("draws a kettlebell, not a plate, in every kettlebell move, inside the picture", () => {
    for (const [name, p] of Object.entries(PATTERNS).filter(([n]) => n.startsWith("kb"))) {
      for (let k = 0; k <= 1.0001; k += 0.05) {
        const props = p.frame(k).props;
        const bells = props.filter((x) => x.t === "kb");
        expect(bells.length, name).toBe(1);
        expect(props.some((x) => x.t === "plate"), name).toBe(false);
        const b = bells[0] as { t: "kb"; h: [number, number]; dir: number; r: number };
        const c = kbBall(b);
        // The ball stays above the floor (y 95), give or take its outline.
        expect(c[1] + b.r, `${name} at ${k.toFixed(2)}`).toBeLessThanOrEqual(96);
        expect(c[1] - b.r, `${name} at ${k.toFixed(2)}`).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

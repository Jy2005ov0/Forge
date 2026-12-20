import { describe, expect, it } from "vitest";
import { PATTERNS, fitBox, hasMove, moveFor, reach, tempo, type P } from "./moveFigure";
import { exerciseIconKey } from "./exerciseIcon";
import { EXERCISES, EXERCISE_BY_NAME } from "../data/exercises";

const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("moving figure", () => {
  it("keeps every limb its own length and stays inside the picture, all the way through every move", () => {
    for (const [name, p] of Object.entries(PATTERNS)) {
      for (let k = 0; k <= 1.0001; k += 0.025) {
        const f = p.frame(k);
        for (const l of [...f.near, ...f.far]) {
          const [a, b] = [dist(l.a, l.b), dist(l.b, l.c)];
          // Legs are 18 + 18, arms 13 + 12.
          expect([18, 13], `${name} at ${k.toFixed(2)}`).toContain(Math.round(a));
          expect([18, 12], `${name} at ${k.toFixed(2)}`).toContain(Math.round(b));
          for (const pt of [l.a, l.b, l.c, ...(l.d ? [l.d] : [])]) {
            expect(pt[0], `${name} x`).toBeGreaterThanOrEqual(0);
            expect(pt[0], `${name} x`).toBeLessThanOrEqual(150);
            expect(pt[1], `${name} y`).toBeGreaterThanOrEqual(0);
            expect(pt[1], `${name} y`).toBeLessThanOrEqual(100);
          }
        }
        expect(f.head[1], `${name} head`).toBeGreaterThanOrEqual(4);
        expect(f.head.every(Number.isFinite)).toBe(true);
      }
    }
  });

  it("has a move for every exercise in the library, picked from what it is", () => {
    const missing = EXERCISES.filter((e) => !(moveFor(exerciseIconKey(e), e.kind) in PATTERNS)).map((e) => e.name);
    expect(missing).toEqual([]);
    // Nothing falls through to the stand-in moves: each icon has its own move or a close one.
    const fallthrough = [...new Set(EXERCISES.map((e) => exerciseIconKey(e)).filter((k) => !hasMove(k)))];
    expect(fallthrough).toEqual([]);
    expect(moveFor("badminton", "cardio")).toBe("overhead");
    expect(moveFor("twist", "strength", "Dumbbell Russian twist")).toBe("seatedTwist");
    expect(moveFor("twist", "strength", "Cable woodchop")).toBe("woodchop");
    expect(moveFor("no-such-thing", "cardio")).toBe("walk");
    expect(moveFor("no-such-thing", "strength")).toBe("squat");
  });

  it("draws every prop with finite numbers", () => {
    for (const [name, p] of Object.entries(PATTERNS))
      for (const k of [0, 0.3, 0.5, 0.8, 1]) {
        const s = JSON.stringify(p.frame(k));
        expect(s, name).not.toMatch(/null|NaN|Infinity/);
      }
  });

  it("frames each move in the picture's 3:2 shape without cutting anything off", () => {
    for (const [name, p] of Object.entries(PATTERNS)) {
      const [x, y, w, h] = fitBox(p);
      expect(w / h, name).toBeCloseTo(1.5);
      expect(w, name).toBeGreaterThanOrEqual(84);
      for (let k = 0; k <= 1; k += 0.05) {
        const f = p.frame(k);
        for (const q of [f.head, ...f.near.flatMap((l) => [l.a, l.b, l.c]), ...f.far.flatMap((l) => [l.a, l.b, l.c])]) {
          expect(q[0], name).toBeGreaterThan(x);
          expect(q[0], name).toBeLessThan(x + w);
          expect(q[1], name).toBeGreaterThan(y);
          expect(q[1], name).toBeLessThan(y + h);
        }
      }
    }
  });

  it("actually moves: start and end positions differ", () => {
    // A back-and-forth move ends where it turns round; a looping one is a quarter of the way round.
    for (const [name, p] of Object.entries(PATTERNS)) expect(JSON.stringify(p.frame(0)), name).not.toBe(JSON.stringify(p.frame(p.cyclic ? 0.25 : 1)));
  });

  it("bends a limb to reach a point, or reaches as far as it can toward it", () => {
    const el = reach([0, 0], [0, 20], 13, 12, 1);
    expect(dist(el, [0, 0])).toBeCloseTo(13);
    expect(dist(el, [0, 20])).toBeCloseTo(12);
    expect(el[0]).toBeLessThan(0);
    expect(reach([0, 0], [0, 20], 13, 12, -1)[0]).toBeGreaterThan(0);
    const far = reach([0, 0], [100, 0], 13, 12, 1);
    expect(far[0]).toBeCloseTo(13);
  });

  it("goes from the start to the end and back in one loop", () => {
    expect(tempo(0, 3)).toBeCloseTo(0);
    expect(tempo(1.5, 3)).toBeCloseTo(1);
    expect(tempo(3, 3)).toBeCloseTo(0);
  });

  it("matches common lifts to the right move", () => {
    const key = (n: string) => exerciseIconKey(EXERCISE_BY_NAME.get(n)!);
    expect(key("Back squat")).toBe("squat");
    expect(key("Barbell bench press")).toBe("bench");
    expect(key("Pull-up")).toBe("pullup");
    expect(key("Dumbbell lateral raise")).toBe("lateralRaise");
    for (const n of ["Back squat", "Barbell bench press", "Pull-up", "Push-up", "Dumbbell curl", "Hip thrust", "Leg press", "Dumbbell lateral raise"]) expect(hasMove(key(n)), n).toBe(true);
  });
});

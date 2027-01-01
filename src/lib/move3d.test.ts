import { describe, expect, it } from "vitest";
import { PATTERNS, type P } from "./moveFigure";
import { isFront, lift, type Pose3, type V } from "./move3d";

const STEPS = [0, 0.2, 0.4, 0.5, 0.6, 0.8, 1];
const points = (p: Pose3): V[] => [
  ...p.bones.flatMap((b) => [b.a, b.b]),
  ...p.joints.map((j) => j.p),
  p.head,
];
/** A stand-in for the browser's path sampling: the path's numbers as points. */
const sample = (d: string): P[][] =>
  d.split(/(?=M)/).map((part) => {
    const n = part.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const out: P[] = [];
    for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
    return out;
  });

describe("3D figure", () => {
  it("every move lifts into 3D with sound numbers, the same parts all the way through", () => {
    for (const [key, p] of Object.entries(PATTERNS)) {
      const first = lift(p.frame(0), key, sample);
      for (const k of STEPS) {
        const pose = lift(p.frame(k), key, sample);
        for (const v of points(pose)) for (const n of v) expect(Number.isFinite(n), `${key} at ${k}`).toBe(true);
        for (const kit of pose.kit) for (const n of JSON.stringify(kit).match(/-?[\d.]+(e-?\d+)?|null/g) ?? []) expect(n, `${key} kit`).not.toBe("null");
        // Nothing pops in or out during the move.
        expect(pose.bones.length, key).toBe(first.bones.length);
        expect(pose.kit.length, key).toBe(first.kit.length);
        // No part of the body goes through the floor (in water there is none).
        if (pose.water === undefined) for (const v of points(pose)) expect(v[1], `${key} at ${k}`).toBeGreaterThan(-4);
      }
      // Two arms and two legs: a limb drawn once is copied to the other side.
      const sides = first.bones.filter((b) => b.side !== "mid");
      expect(sides.filter((b) => b.side === "near").length, key).toBe(sides.filter((b) => b.side === "far").length);
    }
  });

  it("a front view is lifted facing the camera, a side view side-on", () => {
    const front = Object.keys(PATTERNS).filter((k) => isFront(PATTERNS[k].frame(0)));
    expect(front.sort()).toEqual(["dance", "fly", "hipAbduct", "jump", "kbHalo", "kbWindmill", "lateralRaise", "sideBend", "skate", "stretch", "taiChi", "treadWater", "woodchop"]);
    // Side view: the shoulders are across the body (z), the arms at each side.
    const curl = lift(PATTERNS.curl.frame(0.5), "curl");
    const sh = curl.bones[1];
    expect(sh.a[2]).toBeLessThan(0);
    expect(sh.b[2]).toBeGreaterThan(0);
  });

  it("what the hands hold goes where the hands are", () => {
    const bells = (p: Pose3) => p.kit.filter((k) => k.t === "rod" && Math.abs(k.a[2] - k.b[2]) > 4 && Math.abs(k.a[2] - k.b[2]) < 6).length;
    // A dumbbell in each hand, one each side.
    expect(bells(lift(PATTERNS.curl.frame(0.5), "curl"))).toBe(2);
    // One kettlebell in both hands: one bell, between the hands.
    const swing = lift(PATTERNS.kbSwing.frame(0.5), "kbSwing");
    expect(swing.kit.filter((k) => k.t === "ball")).toHaveLength(1);
    const hands = swing.joints.filter((j) => j.side !== "mid" && j.r < 2.2);
    expect(Math.max(...hands.map((h) => Math.abs(h.p[2])))).toBeLessThan(6);
    // A one-arm press: one kettlebell, and the other arm hangs free.
    const press = lift(PATTERNS.kbPress.frame(1), "kbPress");
    expect(press.kit.filter((k) => k.t === "ball")).toHaveLength(1);
    // A barbell runs across the body with a plate at each end.
    const squat = lift(PATTERNS.squat.frame(0.5), "squat");
    const bar = squat.kit.find((k) => k.t === "rod")!;
    expect(bar.t === "rod" && Math.abs(bar.a[2] - bar.b[2])).toBe(30);
    expect(squat.kit.filter((k) => k.t === "disc")).toHaveLength(2);
  });

  it("bars, walls and water are the right way round", () => {
    // A pull-up bar overhead runs across the body.
    for (const key of ["pullup", "hang"]) {
      const bar = lift(PATTERNS[key].frame(0.5), key).kit.find((k) => k.t === "rod")!;
      expect(bar.t === "rod" && Math.abs(bar.a[2] - bar.b[2]), key).toBe(30);
    }
    // Dip bars: two, one under each hand.
    const dip = lift(PATTERNS.dip.frame(0.5), "dip").kit.filter((k) => k.t === "rod" && k.a[1] === k.b[1] && k.a[0] !== k.b[0]);
    expect(dip).toHaveLength(2);
    expect(Math.sign(dip[0].t === "rod" ? dip[0].a[2] : 0)).not.toBe(Math.sign(dip[1].t === "rod" ? dip[1].a[2] : 0));
    // Climbing is on a wall.
    expect(lift(PATTERNS.climb.frame(0.5), "climb").kit.some((k) => k.t === "block")).toBe(true);
    // Swimmers are in water, with the surface where the drawing has it; a fishing line is not water.
    expect(Math.abs(lift(PATTERNS.swim.frame(0.5), "swim", sample).water! - 45)).toBeLessThan(1.5);
    expect(lift(PATTERNS.treadWater.frame(0.5), "treadWater", sample).water).toBeDefined();
    expect(lift(PATTERNS.fish.frame(0), "fish", sample).water).toBeUndefined();
    // A jump rope is drawn from the hands.
    expect(lift(PATTERNS.jumpRope.frame(0.3), "jumpRope", sample).kit.filter((k) => k.t === "rod").length).toBeGreaterThan(2);
  });
});

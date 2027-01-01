// The exercise figure in 3D. Every move is drawn as a side view (or a front view) on a flat grid;
// this lifts each frame into 3D: the side view's limbs go to the near and far side of the body,
// a limb drawn only once is copied to the other side, and what the hands hold goes where the
// hands are: one weight held in both hands sits between them, a weight in each hand goes to each,
// and a one-arm move leaves the other arm free. Units are the grid's, with x forward, y up from
// the floor and z to the figure's side.
import { kbBall, reach, type Frame, type Limb, type P, type Prop } from "./moveFigure";

export type V = [number, number, number];
export type Side = "near" | "far" | "mid";
export type Bone = { a: V; b: V; r: number; side: Side };
export type Joint = { p: V; r: number; side: Side };
export type Kit =
  | { t: "rod"; a: V; b: V; r: number }
  | { t: "disc"; c: V; r: number; axis: "x" | "z" }
  | { t: "ball"; c: V; r: number }
  | { t: "ring"; c: V; r: number }
  | { t: "block"; c: V; size: V; rot?: number };
export type Pose3 = { bones: Bone[]; joints: Joint[]; head: V; kit: Kit[]; water?: number };

const FLOOR = 95;
const SHOULDER = 5.4; // half the shoulders' width
const HIP = 3.7;
const LIMB = { arm: 2.2, leg: 2.9 };
const GRIP = 1.8; // half the gap between two hands on one handle

/** A weight in each hand. */
const PAIR = new Set(["curl", "frontRaise", "shrug", "calf", "lunge", "wrist", "kbCarry", "kbFrontSquat", "kbThruster", "kbFloorPress", "battleRopes", "skiErg", "ski", "singleLegRdl"]);
/** One arm works; the other is free. */
const ONE_ARM = new Set(["kbPress", "kbPushPress", "kbClean", "kbCleanPress", "kbSnatch", "kbRow", "kbGetUp", "kickback"]);
/** A bar overhead that runs across the body. */
const CROSS_BAR = new Set(["pullup", "hang", "pulldown"]);
/** A wall rather than a post. */
export const WALL = new Set(["climb", "handstand", "wallSit"]);
/** Moves done facing a wall: seen from behind, so the wall does not hide the figure. */
export const FACING_WALL = new Set(["climb", "handstand"]);
/** Long tables and counters, wider than a bench. */
const TABLE = new Set(["sitTable", "counter"]);

export const isFront = (f: Frame) => f.trunk.length >= 3;
const side3 = (p: P, z: number): V => [p[0] - 75, FLOOR - p[1], z];
const front3 = (p: P): V => [0, FLOOR - p[1], p[0] - 75];
const isLeg = (l: Limb) => !!l.d;
const near = (a: P, b: P, d: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < d;

/** A limb's bones, the z of each point given (so both hands can meet on one handle). */
function limbBones(pts3: V[], leg: boolean, side: Side, out: Pose3) {
  const r = leg ? LIMB.leg : LIMB.arm;
  for (let i = 0; i + 1 < pts3.length; i++) {
    // The forearm and foot taper a little.
    const ri = i === 0 ? r : i === 1 ? r * 0.86 : r * 0.7;
    out.bones.push({ a: pts3[i], b: pts3[i + 1], r: ri, side });
    out.joints.push({ p: pts3[i + 1], r: ri, side });
  }
  out.joints.push({ p: pts3[0], r: r * 1.05, side });
}
const pts2 = (l: Limb) => [l.a, l.b, l.c, ...(l.d ? [l.d] : [])];

/** A free arm hanging from the shoulder, resting on the floor if that is nearer. */
function freeArm(sh: P, rest?: P): Limb {
  const to: P = rest ?? [sh[0] + 1, Math.min(sh[1] + 23.5, FLOOR - 1.5)];
  const el = reach(sh, to, 13, 12, -1);
  const a = Math.atan2(to[1] - el[1], to[0] - el[0]);
  return { a: sh, b: el, c: [el[0] + Math.cos(a) * 12, el[1] + Math.sin(a) * 12] };
}

/** Where the ends of the limbs are, for putting what they hold there. */
type End = { p2: P; z: number; both: boolean; arm?: boolean };

/**
 * One frame in 3D. `key` is the move's pattern (some are held or built differently), and
 * `sample` turns an SVG path into points (in the browser; without it paths are left out).
 */
export function lift(f: Frame, key = "", sample?: (d: string) => P[][]): Pose3 {
  const out: Pose3 = { bones: [], joints: [], head: [0, 0, 0], kit: [] };
  const ends: End[] = [];
  const front = isFront(f);
  // With one arm drawn, does a held thing sit between both hands (one handle), or in each?
  const pair = PAIR.has(key), oneArm = ONE_ARM.has(key);
  let meet = false;
  if (front) {
    const to = (p: P) => front3(p);
    const [shoulders, spine, hips] = f.trunk;
    out.bones.push({ a: to([shoulders[0], shoulders[1]]), b: to([shoulders[2], shoulders[3]]), r: 3.1, side: "mid" });
    out.bones.push({ a: to([spine[0], spine[1]]), b: to([spine[2], spine[3]]), r: 5.4, side: "mid" });
    out.bones.push({ a: to([hips[0], hips[1]]), b: to([hips[2], hips[3]]), r: 3.6, side: "mid" });
    f.near.forEach((l, i) => {
      limbBones(pts2(l).map(to), isLeg(l), i % 2 === 0 ? "near" : "far", out);
      ends.push({ p2: isLeg(l) ? l.d! : l.c, z: l.c[0] - 75, both: false, arm: !isLeg(l) });
    });
    out.head = to(f.head);
  } else {
    const [hx, hy, sx, sy] = f.trunk[0];
    const hip: P = [hx, hy], sh: P = [sx, sy];
    // The body: a chest from hips to shoulders, with the shoulders and hips across it.
    out.bones.push({ a: side3(hip, 0), b: side3(sh, 0), r: 5.4, side: "mid" });
    out.bones.push({ a: side3(sh, -SHOULDER), b: side3(sh, SHOULDER), r: 3.1, side: "mid" });
    out.bones.push({ a: side3(hip, -HIP), b: side3(hip, HIP), r: 3.6, side: "mid" });
    const nearLeg = f.near.find(isLeg)!, nearArm = f.near.find((l) => !isLeg(l))!;
    const farLeg = f.far.find(isLeg), farArm = f.far.find((l) => !isLeg(l));
    limbBones(pts2(nearLeg).map((p) => side3(p, HIP)), true, "near", out);
    limbBones(pts2(farLeg ?? nearLeg).map((p) => side3(p, -HIP)), true, "far", out);
    ends.push({ p2: nearLeg.d!, z: HIP, both: !farLeg }, ...(farLeg ? [{ p2: farLeg.d!, z: -HIP, both: false }] : []));
    // The arms. One drawn arm holding one thing in both hands: the hands meet on it.
    const holds = f.props.some((pr) => pr.t !== "line" && pr.t !== "path" && (pr.t === "kb" ? near(pr.h, nearArm.c, 7) : "c" in pr && near(pr.c, nearArm.c, 9)) && !(pr.t === "plate" && pr.r >= 6))
      || f.props.some((pr) => (pr.t === "line" && lineTouches(pr.pts, nearArm.c)) || (pr.t === "path" && !CROSS_BAR.has(key)));
    meet = !farArm && !pair && !oneArm && holds && !CROSS_BAR.has(key);
    const armZ = (l: Limb, w: number) => {
      const hz = meet ? Math.sign(w) * GRIP : w;
      return pts2(l).map((p, i) => side3(p, i === 0 ? w : i === 1 ? (w + hz) / 2 + Math.sign(w) * 1.2 : hz));
    };
    limbBones(armZ(nearArm, SHOULDER), false, "near", out);
    const other = farArm ?? (oneArm ? freeArm(sh, key === "kbRow" ? nearLeg.b : undefined) : nearArm);
    limbBones(armZ(other, -SHOULDER), false, "far", out);
    ends.push({ p2: nearArm.c, z: meet ? 0 : SHOULDER, both: !farArm && !oneArm && !meet, arm: true });
    if (farArm) ends.push({ p2: farArm.c, z: -SHOULDER, both: false, arm: true });
    out.head = side3(f.head, 0);
  }

  const pos = (p: P, z = 0): V => (front ? front3(p) : side3(p, z));
  /** Puts what is held at the nearest hand (or foot), and at the other one too when the limb was copied. */
  const held = (p: P, make: (z: number) => Kit[], reachOf = 9) => {
    let best: End | undefined, d = reachOf;
    for (const e of ends) {
      const dd = Math.hypot(e.p2[0] - p[0], e.p2[1] - p[1]);
      if (dd < d) (best = e), (d = dd);
    }
    if (front || !best) return out.kit.push(...make(0));
    out.kit.push(...make(best.z));
    if (best.both) out.kit.push(...make(-best.z));
  };
  const rodChain = (pts: P[], r: number, z: number) => {
    for (let j = 0; j + 1 < pts.length; j++) out.kit.push({ t: "rod", a: pos(pts[j], z), b: pos(pts[j + 1], z), r });
  };
  const lastHeld: { pts: P[]; z: number }[] = [];
  for (const pr of f.props) addProp(pr);

  function addProp(pr: Prop) {
    if (pr.t === "line") {
      const pts: P[] = [];
      for (let j = 0; j + 1 < pr.pts.length; j += 2) pts.push([pr.pts[j], pr.pts[j + 1]]);
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys);
      const w = pr.w ?? 1.8;
      // Long lines are the floor or water: the 3D scene has its own floor.
      if (dx >= 100) return;
      if (front) return rodChain(pts, w * 0.45, 0);
      if (CROSS_BAR.has(key) && dy < 1 && w >= 2.5 && w < 3) {
        // A bar overhead, across the body, where the hands grip it.
        const hand = ends.find((e) => lineTouches(pr.pts, e.p2, 6));
        const x = hand ? hand.p2[0] : (xs[0] + xs[1]) / 2;
        return out.kit.push({ t: "rod", a: side3([x, ys[0]], -15), b: side3([x, ys[0]], 15), r: 0.75 });
      }
      if (key === "dip" && dy < 1 && w >= 3) {
        // Parallel bars, one under each hand.
        for (const z of [SHOULDER + 1.5, -SHOULDER - 1.5]) out.kit.push({ t: "rod", a: side3(pts[0], z), b: side3(pts[1], z), r: 0.9 });
        return;
      }
      if (WALL.has(key) && dx < 1 && dy > 60) {
        // A wall the figure faces.
        const c: P = [xs[0] + 1.2, (ys[0] + ys[1]) / 2];
        return out.kit.push({ t: "block", c: side3(c, 0), size: [2, dy, 16] });
      }
      if (w >= 3 && dy < dx * 0.9) {
        // A bench, seat, table or deck: a slab across the body.
        const depth = TABLE.has(key) && w === 3 ? 24 : key === "rowErg" || key === "treadmill" ? (key === "rowErg" ? 5 : 14) : 11;
        for (let j = 0; j + 1 < pts.length; j++) {
          const a = pts[j], b = pts[j + 1];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const rot = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
          out.kit.push({ t: "block", c: side3([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 0), size: [len, w * 0.7, depth], rot });
        }
        return;
      }
      // A handle, pole, club or cable: with the hand that holds it, if one does.
      // A part joined to a held one (a paddle's blade) goes with it.
      const joined = lastHeld.find((h) => pts.some((q) => h.pts.some((r) => near(q, r, 3))));
      if (joined) return rodChain(pts, w * 0.45, joined.z);
      // Held in the hands; anything else (a pedal under a foot) is in the middle.
      const touching = ends.filter((e) => e.arm && lineTouches(pr.pts, e.p2, 4));
      if (!touching.length) return rodChain(pts, w * 0.45, 0);
      if (touching.length > 1 || front) {
        // Held in both hands: between them.
        const z = touching.reduce((s2, e) => s2 + e.z, 0) / touching.length;
        lastHeld.push({ pts, z });
        return rodChain(pts, w * 0.45, z);
      }
      lastHeld.push({ pts, z: touching[0].z });
      rodChain(pts, w * 0.45, touching[0].z);
      if (touching[0].both) rodChain(pts, w * 0.45, -touching[0].z);
    } else if (pr.t === "plate") {
      if (pr.r >= 6) {
        if (front) return out.kit.push({ t: "disc", c: pos(pr.c), r: pr.r, axis: "x" });
        // A barbell across the body, a plate at each end.
        out.kit.push({ t: "rod", a: side3(pr.c, -15), b: side3(pr.c, 15), r: 0.6 });
        out.kit.push({ t: "disc", c: side3(pr.c, 11), r: pr.r, axis: "z" }, { t: "disc", c: side3(pr.c, -11), r: pr.r, axis: "z" });
      } else if (key === "legMachine") {
        // The leg machine's pad, across both shins.
        out.kit.push({ t: "rod", a: side3(pr.c, -7), b: side3(pr.c, 7), r: pr.r });
      } else held(pr.c, (z) => [{ t: "ball", c: pos(pr.c, z), r: pr.r }], pr.r + 6);
    } else if (pr.t === "bell") {
      held(pr.c, (z) => {
        const c = pos(pr.c, z);
        return [
          { t: "rod", a: [c[0], c[1], c[2] - 2.6], b: [c[0], c[1], c[2] + 2.6], r: 0.45 },
          { t: "disc", c: [c[0], c[1], c[2] - 2.4], r: pr.r * 0.85, axis: "z" },
          { t: "disc", c: [c[0], c[1], c[2] + 2.4], r: pr.r * 0.85, axis: "z" },
        ];
      });
    } else if (pr.t === "kb") {
      held(pr.h, (z) => [
        { t: "ring", c: pos(pr.h, z), r: pr.r * 0.55 },
        { t: "ball", c: pos(kbBall(pr), z), r: pr.r },
      ]);
    } else if (pr.t === "ring" && key === "foamRoll") {
      // A foam roller: a fat roll across under the back.
      out.kit.push({ t: "rod", a: side3(pr.c, -12), b: side3(pr.c, 12), r: pr.r });
    } else if (pr.t === "ring") held(pr.c, (z) => [{ t: "ring", c: pos(pr.c, z), r: pr.r }], pr.r + 3);
    else if (pr.t === "box") out.kit.push({ t: "block", c: pos(pr.c), size: front ? [8, pr.h, pr.w] : [pr.w, pr.h, 9] });
    else if (pr.t === "path" && sample) {
      for (const pts of sample(pr.d)) {
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        // A wide, flat wavy line is the water's surface.
        if (Math.max(...xs) - Math.min(...xs) >= 90 && Math.max(...ys) - Math.min(...ys) < 12) {
          out.water = FLOOR - pts.reduce((s, q) => s + q[1], 0) / pts.length;
          continue;
        }
        const touch = ends.find((e) => near(e.p2, pts[0], 5) || near(e.p2, pts[pts.length - 1], 5));
        if (touch) held(touch.p2, (z) => (rodChain(pts, 0.5, z), []), 6);
        else rodChain(pts, 0.55, 0);
      }
    }
  }
  return out;
}

/** Whether a point is on (within d of) a polyline. */
function lineTouches(pts: number[], p: P, d = 4) {
  for (let j = 0; j + 3 < pts.length; j += 2) {
    const ax = pts[j], ay = pts[j + 1], bx = pts[j + 2], by = pts[j + 3];
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / l2)) : 0;
    if (Math.hypot(ax + (bx - ax) * t - p[0], ay + (by - ay) * t - p[1]) < d) return true;
  }
  return false;
}

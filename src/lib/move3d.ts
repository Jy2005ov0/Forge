// The exercise figure in 3D. Every move is drawn as a side view (or a front view) on a flat grid;
// this lifts each frame into 3D: the side view's limbs go to the near and far side of the body,
// a limb drawn only once is mirrored to the other side, and weights go where the hands are.
// Units are the grid's, with x forward, y up from the floor and z to the figure's side.
import { kbBall, type Frame, type Limb, type P } from "./moveFigure";

export type V = [number, number, number];
export type Side = "near" | "far" | "mid";
export type Bone = { a: V; b: V; r: number; side: Side };
export type Joint = { p: V; r: number; side: Side };
export type Kit =
  | { t: "rod"; a: V; b: V; r: number }
  | { t: "disc"; c: V; r: number; axis: "x" | "z" }
  | { t: "ball"; c: V; r: number }
  | { t: "ring"; c: V; r: number }
  | { t: "block"; c: V; size: V };
export type Pose3 = { bones: Bone[]; joints: Joint[]; head: V; kit: Kit[] };

const FLOOR = 95;
const SHOULDER = 5.4; // half the shoulders' width
const HIP = 3.7;
const LIMB = { arm: 2.2, leg: 2.9 };

const isFront = (f: Frame) => f.trunk.length >= 3;
const side3 = (p: P, z: number): V => [p[0] - 75, FLOOR - p[1], z];
const front3 = (p: P, x = 0): V => [x, FLOOR - p[1], p[0] - 75];
const isLeg = (l: Limb) => !!l.d;

function limbBones(l: Limb, to: (p: P) => V, side: Side, out: Pose3) {
  const pts = [l.a, l.b, l.c, ...(l.d ? [l.d] : [])].map(to);
  const r = isLeg(l) ? LIMB.leg : LIMB.arm;
  for (let i = 0; i + 1 < pts.length; i++) {
    // The foot and forearm taper a little.
    const ri = i === 0 ? r : i === 1 ? r * 0.86 : r * 0.7;
    out.bones.push({ a: pts[i], b: pts[i + 1], r: ri, side });
    out.joints.push({ p: pts[i + 1], r: ri, side });
  }
  out.joints.push({ p: pts[0], r: r * 1.05, side });
}

/** The hands, in 3D, for putting weights in them. */
type Hand = { p2: P; z: number; mirrored: boolean };

export function lift(f: Frame): Pose3 {
  const out: Pose3 = { bones: [], joints: [], head: [0, 0, 0], kit: [] };
  const hands: Hand[] = [];
  if (isFront(f)) {
    const to = (p: P) => front3(p);
    const [shoulders, spine, hips] = f.trunk;
    out.bones.push({ a: to([shoulders[0], shoulders[1]]), b: to([shoulders[2], shoulders[3]]), r: 3.1, side: "mid" });
    out.bones.push({ a: to([spine[0], spine[1]]), b: to([spine[2], spine[3]]), r: 5.4, side: "mid" });
    out.bones.push({ a: to([hips[0], hips[1]]), b: to([hips[2], hips[3]]), r: 3.6, side: "mid" });
    f.near.forEach((l, i) => {
      limbBones(l, to, i % 2 === 0 ? "near" : "far", out);
      if (!isLeg(l)) hands.push({ p2: l.c, z: l.c[0] - 75, mirrored: false });
    });
    out.head = to(f.head);
  } else {
    const [hx, hy, sx, sy] = f.trunk[0];
    const hip: P = [hx, hy], sh: P = [sx, sy];
    const at = (z: number) => (p: P) => side3(p, z);
    // The body: a chest from hips to shoulders, with the shoulders and hips across it.
    out.bones.push({ a: side3(hip, 0), b: side3(sh, 0), r: 5.4, side: "mid" });
    out.bones.push({ a: side3(sh, -SHOULDER), b: side3(sh, SHOULDER), r: 3.1, side: "mid" });
    out.bones.push({ a: side3(hip, -HIP), b: side3(hip, HIP), r: 3.6, side: "mid" });
    const nearLeg = f.near.find(isLeg), nearArm = f.near.find((l) => !isLeg(l));
    const farLeg = f.far.find(isLeg), farArm = f.far.find((l) => !isLeg(l));
    const put = (l: Limb | undefined, mirror: Limb | undefined, w: number) => {
      if (l) limbBones(l, at(w), "near", out);
      const other = mirror ?? l;
      if (other) limbBones(other, at(-w), "far", out);
    };
    put(nearLeg, farLeg, HIP);
    put(nearArm, farArm, SHOULDER);
    if (nearArm) hands.push({ p2: nearArm.c, z: SHOULDER, mirrored: !farArm });
    if (farArm) hands.push({ p2: farArm.c, z: -SHOULDER, mirrored: false });
    out.head = side3(f.head, 0);
  }

  const front = isFront(f);
  const pos = (p: P, z = 0): V => (front ? front3(p) : side3(p, z));
  // A weight held in a hand goes to that hand, and to the other hand too when the arm was mirrored.
  const held = (p: P, make: (z: number) => Kit[]) => {
    let best: Hand | undefined, d = 7;
    for (const h of hands) {
      const dd = Math.hypot(h.p2[0] - p[0], h.p2[1] - p[1]);
      if (dd < d) (best = h), (d = dd);
    }
    if (front) return out.kit.push(...make(0));
    if (!best) return out.kit.push(...make(0));
    out.kit.push(...make(best.z));
    if (best.mirrored) out.kit.push(...make(-best.z));
  };
  for (const pr of f.props) {
    if (pr.t === "line") {
      const xs = pr.pts.filter((_, j) => j % 2 === 0);
      // Long lines are the floor or water: the 3D scene has its own floor.
      if (Math.max(...xs) - Math.min(...xs) >= 100) continue;
      for (let j = 0; j + 3 < pr.pts.length; j += 2)
        out.kit.push({ t: "rod", a: pos([pr.pts[j], pr.pts[j + 1]]), b: pos([pr.pts[j + 2], pr.pts[j + 3]]), r: (pr.w ?? 1.8) * 0.45 });
    } else if (pr.t === "plate") {
      if (front) out.kit.push({ t: "disc", c: pos(pr.c), r: pr.r, axis: "x" });
      else {
        // A barbell across the body, a plate at each end.
        const c = pr.c;
        out.kit.push({ t: "rod", a: side3(c, -15), b: side3(c, 15), r: 0.6 });
        out.kit.push({ t: "disc", c: side3(c, 11), r: pr.r, axis: "z" }, { t: "disc", c: side3(c, -11), r: pr.r, axis: "z" });
      }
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
    } else if (pr.t === "ring") out.kit.push({ t: "ring", c: pos(pr.c), r: pr.r });
    else if (pr.t === "box") out.kit.push({ t: "block", c: pos(pr.c), size: front ? [8, pr.h, pr.w] : [pr.w, pr.h, 9] });
  }
  return out;
}

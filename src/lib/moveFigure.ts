// A drawn figure that moves through an exercise at a steady tempo: one loop per pattern of
// movement (squat, hinge, press, pull…), picked from the exercise's pictogram key. Each pattern
// is a function of k, 0 at the start position and 1 at the end; the figure's limbs keep their
// length because joints come from angles or from reaching a hand or foot to a fixed point.
// Drawn on a 150 × 100 grid with the floor at y = 95.

export type P = [number, number];
export type Prop =
  | { t: "line"; pts: number[]; w?: number }
  | { t: "plate"; c: P; r: number; back?: boolean }
  | { t: "bell"; c: P; r: number };
export type Limb = { a: P; b: P; c: P; d?: P };
export type Frame = {
  head: P;
  /** Neck to hip, or for a front view the shoulders, spine and hips. */
  trunk: number[][];
  near: Limb[];
  far: Limb[];
  props: Prop[];
};
export type Pattern = { period: number; frame: (k: number) => Frame };

const T = 24, TH = 18, SH = 18, UA = 13, FA = 12, NECK = 7, FOOT = 5.5, FLOOR = 95;
const rad = (d: number) => (d * Math.PI) / 180;
const go = (p: P, deg: number, len: number): P => [p[0] + Math.cos(rad(deg)) * len, p[1] + Math.sin(rad(deg)) * len];
const ang = (a: P, b: P) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixP = (a: P, b: P, k: number): P => [mix(a[0], b[0], k), mix(a[1], b[1], k)];

/** The middle joint of a two-part limb from root to tip: s = 1 bends it clockwise, -1 anticlockwise. */
export function reach(root: P, tip: P, l1: number, l2: number, s: 1 | -1): P {
  const d = Math.max(Math.abs(l1 - l2) + 1e-6, Math.min(l1 + l2 - 1e-6, Math.hypot(tip[0] - root[0], tip[1] - root[1])));
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  return go(root, ang(root, tip) + s * (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI, l1);
}

type Arm = { to: P; s: 1 | -1 } | { ua: number; fa: number };
type Leg = { to: P; s: 1 | -1; foot?: number } | { th: number; sh: number; foot?: number };

function arm(sh: P, a: Arm): Limb {
  if ("to" in a) {
    const el = reach(sh, a.to, UA, FA, a.s);
    // A target too far away leaves the hand on the line to it, at full reach.
    return { a: sh, b: el, c: go(el, ang(el, a.to), FA) };
  }
  const el = go(sh, a.ua, UA);
  return { a: sh, b: el, c: go(el, a.fa, FA) };
}
function leg(hip: P, l: Leg): Limb {
  let kn: P, an: P;
  if ("to" in l) {
    kn = reach(hip, l.to, TH, SH, l.s);
    an = go(kn, ang(kn, l.to), SH);
  } else {
    kn = go(hip, l.th, TH);
    an = go(kn, l.sh, SH);
  }
  return { a: hip, b: kn, c: an, d: go(an, l.foot ?? 0, FOOT) };
}

/** A side view, facing right. */
function side(o: { hip: P; torso: number; arm: Arm; leg: Leg; arm2?: Arm; leg2?: Leg; props?: (j: { sh: P; hand: P; hand2?: P; hip: P; head: P }) => Prop[]; tilt?: number }): Frame {
  const sh = go(o.hip, o.torso, T);
  const head = go(sh, o.torso + (o.tilt ?? 0), NECK);
  const a = arm(sh, o.arm);
  const a2 = o.arm2 ? arm(sh, o.arm2) : undefined;
  const near = [leg(o.hip, o.leg), a];
  const far = [...(o.leg2 ? [leg(o.hip, o.leg2)] : []), ...(a2 ? [a2] : [])];
  return { head, trunk: [[...o.hip, ...sh]], near, far, props: o.props?.({ sh, hand: a.c, hand2: a2?.c, hip: o.hip, head }) ?? [] };
}

/** A front view: arms at angle a on the right and mirrored on the left (0 = straight out, 90 = down). */
function front(o: { y?: number; ua: number; fa: number; feet?: number; leg?: number; props?: (hands: [P, P]) => Prop[] }): Frame {
  const y = o.y ?? 0;
  const cx = 75;
  const shR: P = [cx + 8, 35 + y], shL: P = [cx - 8, 35 + y];
  const hipR: P = [cx + 5, 59 + y], hipL: P = [cx - 5, 59 + y];
  const mirror = (d: number) => 180 - d;
  const armR = arm(shR, { ua: o.ua, fa: o.fa });
  const armL = arm(shL, { ua: mirror(o.ua), fa: mirror(o.fa) });
  const spread = o.feet ?? 7;
  // Straight legs, angled out so the feet are `spread` from the middle.
  const out = (Math.asin(Math.min(1, (spread - 5) / (TH + SH))) * 180) / Math.PI;
  const legR = leg(hipR, { th: 90 - (o.leg ?? out), sh: 90 - (o.leg ?? out), foot: 0 });
  const legL = leg(hipL, { th: 90 + out, sh: 90 + out, foot: 180 });
  return {
    head: [cx, 27 + y],
    trunk: [[...shL, ...shR], [cx, 31 + y, cx, 59 + y], [...hipL, ...hipR]],
    near: [legR, legL, armR, armL],
    far: [],
    props: o.props?.([armR.c, armL.c]) ?? [],
  };
}

const stand = (x = 75): { hip: P; leg: Leg } => ({ hip: [x, FLOOR - 2 - TH - SH], leg: { to: [x, FLOOR - 2], s: -1 } });
const floorLine: Prop = { t: "line", pts: [8, FLOOR, 142, FLOOR], w: 1.5 };
const bar = (c: P, r = 7): Prop => ({ t: "plate", c, r });
const bell = (c: P, r = 3.6): Prop => ({ t: "bell", c, r });
const behind = (sh: P, torso: number, by = 3): P => go(sh, torso - 90, by);

export const PATTERNS: Record<string, Pattern> = {};

/** A squat with the bar on the upper back (or across the front of the shoulders), hands holding it. */
function barOnBack(hip: P, torso: number, footX: number, inFront = false): Frame {
  const sh = go(hip, torso, T);
  const c = inFront ? go(go(sh, torso + 90, 6), torso, 1) : go(behind(sh, torso, 6), torso, 1);
  const hand = inFront ? go(c, torso + 90, 1) : go(c, torso + 90, 3);
  return side({ hip, torso, leg: { to: [footX, FLOOR - 2], s: -1 }, arm: { to: hand, s: 1 }, props: () => [floorLine, { ...bar(c, 6.5), back: !inFront }] });
}

Object.assign(PATTERNS, {
  squat: { period: 3.2, frame: (k: number) => barOnBack(mixP([74, 57], [57, 73], k), mix(-90, -50, k), 76) },
  frontSquat: { period: 3.2, frame: (k: number) => barOnBack(mixP([74, 57], [60, 75], k), mix(-90, -68, k), 76, true) },
  deadlift: {
    period: 3.4,
    frame: (k: number) => {
      // From the floor to standing tall: hips and shoulders rise together, the bar close to the legs.
      const hip = mixP([56, 66], [72, 57], k);
      const torso = mix(-30, -88, k);
      const sh = go(hip, torso, T);
      return side({ hip, torso, leg: { to: [74, FLOOR - 2], s: -1 }, arm: { to: [sh[0], sh[1] + 30], s: 1 }, props: ({ hand }) => [floorLine, bar(hand)] });
    },
  },
  lunge: {
    period: 3.2,
    frame: (k: number) =>
      side({
        hip: mixP([72, 57], [70, 70], k),
        torso: -90,
        leg: { to: [92, FLOOR - 2], s: -1 },
        leg2: { to: [48, FLOOR - 4.5], s: 1, foot: 35 },
        arm: { ua: 92, fa: 90 },
        props: ({ hand }) => [floorLine, bell(hand)],
      }),
  },
  bench: {
    period: 3.2,
    frame: (k: number) => {
      return side({
        hip: [76, 62],
        torso: 180,
        leg: { to: [96, FLOOR - 2], s: -1 },
        arm: { to: mixP([53, 37], [58, 52], k), s: 1 },
        props: ({ hand }) => [floorLine, { t: "line", pts: [38, 66, 88, 66], w: 4 }, { t: "line", pts: [44, 66, 44, FLOOR] }, { t: "line", pts: [82, 66, 82, FLOOR] }, bar(hand)],
      });
    },
  },
  incline: {
    period: 3.2,
    frame: (k: number) =>
      side({
        hip: [80, 70],
        torso: -128,
        leg: { to: [104, FLOOR - 2], s: -1 },
        arm: { to: mixP([68, 26], [72, 42], k), s: 1 },
        props: ({ hand }) => [floorLine, { t: "line", pts: [52, 38, 76, 73, 96, 73], w: 4 }, { t: "line", pts: [86, 73, 86, FLOOR] }, bar(hand)],
      }),
  },
  pushup: {
    period: 2.8,
    frame: (k: number) => {
      // A straight body pivoting on the toes; the hands stay on the floor.
      const ankle: P = [34, FLOOR - 4];
      const lean = mix(-23, -7, k);
      const hip = go(ankle, lean, TH + SH);
      return side({ hip, torso: lean, leg: { to: ankle, s: -1, foot: 70 }, arm: { to: [96, FLOOR], s: 1 }, props: () => [floorLine] });
    },
  },
  dip: {
    period: 3,
    frame: (k: number) => {
      const torso = mix(-84, -70, k);
      const sh = mixP([74, 24], [70, 38], k);
      const hip = go(sh, torso + 180, T);
      return side({
        hip,
        torso,
        leg: { th: 105, sh: 150, foot: 60 },
        arm: { to: [76, 49], s: 1 },
        props: () => [floorLine, { t: "line", pts: [56, 49, 98, 49], w: 3 }, { t: "line", pts: [60, 49, 60, FLOOR] }, { t: "line", pts: [94, 49, 94, FLOOR] }],
      });
    },
  },
  ohp: {
    period: 3,
    frame: (k: number) => {
      const s = stand();
      const sh = go(s.hip, -90, T);
      return side({ ...s, torso: -90, arm: { to: mixP([sh[0] + 9, sh[1] - 1], [sh[0] + 1, sh[1] - 25], k), s: 1 }, props: ({ hand }) => [floorLine, bar(hand, 6)] });
    },
  },
  pullup: {
    period: 3.2,
    frame: (k: number) => {
      const sh = mixP([76, 34], [73, 20], k);
      const hip = go(sh, 92, T);
      return side({
        hip,
        torso: -88,
        leg: { th: mix(96, 100, k), sh: mix(100, 120, k), foot: 70 },
        arm: { to: [78, 9], s: -1 },
        props: () => [{ t: "line", pts: [40, 9, 112, 9], w: 2.5 }],
      });
    },
  },
  pulldown: {
    period: 3.2,
    frame: (k: number) =>
      side({
        hip: [66, 72],
        torso: -100,
        leg: { th: 0, sh: 88 },
        arm: { to: mixP([74, 12], [72, 41], k), s: -1 },
        props: ({ hand }) => [floorLine, { t: "line", pts: [52, 76, 74, 76], w: 4 }, { t: "line", pts: [63, 76, 63, FLOOR] }, { t: "line", pts: [hand[0], hand[1], 74, 4] }, { t: "line", pts: [hand[0] - 14, hand[1], hand[0] + 14, hand[1]], w: 2.5 }],
      }),
  },
  row: {
    period: 3,
    frame: (k: number) => {
      const hip: P = [60, 62];
      const torso = -22;
      const sh = go(hip, torso, T);
      return side({ hip, torso, leg: { to: [70, FLOOR - 2], s: -1 }, arm: { to: mixP([sh[0], sh[1] + 26], [sh[0] - 10, sh[1] + 11], k), s: 1 }, props: ({ hand }) => [floorLine, bar(hand)] });
    },
  },
  facePull: {
    period: 3,
    frame: (k: number) => {
      const s = stand(66);
      const sh = go(s.hip, -90, T);
      return side({
        ...s,
        torso: -90,
        arm: { to: mixP([sh[0] + 24, sh[1] - 2], [sh[0] + 5, sh[1] - 7], k), s: -1 },
        props: ({ hand }) => [floorLine, { t: "line", pts: [hand[0], hand[1], 136, 30] }, { t: "line", pts: [136, 24, 136, FLOOR], w: 3 }],
      });
    },
  },
  curl: {
    period: 3,
    frame: (k: number) => side({ ...stand(), torso: -90, arm: { ua: 92, fa: mix(88, -78, k) }, props: ({ hand }) => [floorLine, bell(hand)] }),
  },
  triceps: {
    period: 3,
    frame: (k: number) => side({ ...stand(), torso: -90, arm: { ua: -98, fa: mix(-92, 125, k) }, props: ({ hand }) => [floorLine, bell(hand, 4)] }),
  },
  pushdown: {
    period: 2.8,
    frame: (k: number) =>
      side({
        ...stand(70),
        torso: -84,
        arm: { ua: 96, fa: mix(-30, 88, k) },
        props: ({ hand }) => [floorLine, { t: "line", pts: [hand[0], hand[1], 100, 6] }, { t: "line", pts: [104, 4, 104, FLOOR], w: 3 }],
      }),
  },
  frontRaise: {
    period: 3,
    frame: (k: number) => side({ ...stand(), torso: -90, arm: { ua: mix(86, -2, k), fa: mix(86, -4, k) }, props: ({ hand }) => [floorLine, bell(hand)] }),
  },
  lateralRaise: {
    period: 3,
    frame: (k: number) => front({ ua: mix(78, -4, k), fa: mix(84, -2, k), props: ([r, l]) => [floorLine, bell(r), bell(l)] }),
  },
  fly: {
    period: 3,
    frame: (k: number) => front({ ua: mix(-8, 116, k), fa: mix(4, 124, k), props: ([r, l]) => [floorLine, { t: "line", pts: [r[0], r[1], 142, 14] }, { t: "line", pts: [l[0], l[1], 8, 14] }] }),
  },
  jump: {
    period: 1.3,
    frame: (k: number) => front({ ua: mix(76, -118, k), fa: mix(84, -112, k), feet: mix(6, 20, k), props: () => [floorLine] }),
  },
  shrug: {
    period: 2.4,
    frame: (k: number) => {
      const s = stand();
      const f = side({ ...s, torso: -90, arm: { ua: 90, fa: 90 } });
      const lift = -5 * k;
      // The shoulders, arms and head rise together; the hips stay put.
      const up = (p: P): P => [p[0], p[1] + lift];
      const a = f.near[1];
      const sh = up(a.a);
      return { ...f, head: up(f.head), trunk: [[...s.hip, ...sh]], near: [f.near[0], { a: sh, b: up(a.b), c: up(a.c) }], props: [floorLine, bell(up(a.c), 4)] };
    },
  },
  calf: {
    period: 2.4,
    frame: (k: number) => {
      const toe: P = [80, FLOOR - 1];
      const foot = mix(12, 62, k);
      const ankle = go(toe, foot + 180, FOOT);
      const hip: P = [ankle[0], ankle[1] - TH - SH];
      return side({ hip, torso: -90, leg: { to: ankle, s: -1, foot }, arm: { ua: 90, fa: 90 }, props: ({ hand }) => [floorLine, bell(hand)] });
    },
  },
  bridge: {
    period: 2.8,
    frame: (k: number) => {
      const sh: P = [44, FLOOR - 3];
      const hip = go(sh, mix(-2, -34, k), T);
      return side({ hip, torso: ang(hip, sh), leg: { to: [96, FLOOR - 2], s: -1 }, arm: { ua: 0, fa: 0 }, props: () => [floorLine] });
    },
  },
  crunch: {
    period: 2.6,
    frame: (k: number) => {
      const hip: P = [74, FLOOR - 3];
      const torso = mix(180, 214, k);
      const sh = go(hip, torso, T);
      return side({ hip, torso, leg: { to: [98, FLOOR - 2], s: -1 }, arm: { to: go(sh, torso + 20, 7), s: 1 }, props: () => [floorLine] });
    },
  },
  legRaise: {
    period: 3,
    frame: (k: number) => {
      const a = mix(-2, -82, k);
      return side({ hip: [72, FLOOR - 3], torso: 180, leg: { th: a, sh: a, foot: a - 90 }, arm: { ua: 2, fa: 2 }, props: () => [floorLine] });
    },
  },
  kbSwing: {
    period: 2,
    frame: (k: number) => {
      const hip = mixP([60, 64], [72, 57], k);
      const torso = mix(-32, -90, k);
      return side({ hip, torso, leg: { to: [74, FLOOR - 2], s: -1 }, arm: { ua: mix(110, 2, k), fa: mix(112, 2, k) }, props: ({ hand }) => [floorLine, bell(hand, 4.4)] });
    },
  },
  legPress: {
    period: 3,
    frame: (k: number) => {
      const hip: P = [58, 76];
      const ankle = go(hip, -35, mix(22, 35, k));
      const foot = -55;
      const toe = go(ankle, foot, FOOT);
      const a = go(ankle, foot + 180, 4), b = go(toe, foot, 4);
      return side({
        hip,
        torso: -150,
        leg: { to: ankle, s: -1, foot },
        arm: { to: [64, 76], s: 1 },
        props: () => [floorLine, { t: "line", pts: [28, 60, 60, 80, 70, 80], w: 4 }, { t: "line", pts: [a[0], a[1], b[0], b[1]], w: 4 }, { t: "line", pts: [56, 80, 56, FLOOR] }],
      });
    },
  },
  legMachine: {
    period: 2.8,
    frame: (k: number) =>
      side({
        hip: [62, 70],
        torso: -96,
        leg: { th: 0, sh: mix(92, 4, k), foot: mix(2, -86, k) },
        arm: { to: [66, 74], s: 1 },
        props: ({ hip }) => [floorLine, { t: "line", pts: [56, 74, 80, 74], w: 4 }, { t: "line", pts: [52, 40, 56, 74], w: 4 }, { t: "line", pts: [70, 74, 70, FLOOR] }, { t: "plate", c: go(go([hip[0] + TH, hip[1]], mix(92, 4, k), SH - 2), mix(92, 4, k) - 90, 3.4), r: 2.6 }],
      }),
  },
  olympic: {
    period: 3,
    frame: (k: number) => {
      // Front squat into a press overhead in one move (a thruster).
      const up = Math.min(1, k * 1.6);
      const press = Math.max(0, k * 1.6 - 0.6);
      const hip = mixP([60, 75], [74, 57], up);
      const torso = mix(-68, -90, up);
      const sh = go(hip, torso, T);
      const hand = mixP(go(sh, torso + 90, 5), [sh[0] + 1, sh[1] - 25], Math.min(1, press));
      return side({ hip, torso, leg: { to: [76, FLOOR - 2], s: -1 }, arm: { to: hand, s: 1 }, props: ({ hand: h }) => [floorLine, bar(h)] });
    },
  },
  hipAbduct: {
    period: 2.6,
    frame: (k: number) => front({ ua: 86, fa: 86, leg: mix(2, 32, k), props: () => [floorLine] }),
  },
  superman: {
    period: 3,
    frame: (k: number) => {
      const hip: P = [76, 58];
      const torso = mix(62, -8, k);
      const sh = go(hip, torso, T);
      return side({
        hip,
        torso,
        tilt: mix(0, -6, k),
        leg: { to: [42, 82], s: 1, foot: 100 },
        arm: { to: go(sh, torso + 160, 8), s: -1 },
        props: () => [floorLine, { t: "line", pts: [70, 62, 84, 62], w: 4 }, { t: "line", pts: [77, 62, 64, FLOOR] }, { t: "line", pts: [38, 86, 48, 86], w: 3 }, { t: "line", pts: [44, 86, 56, FLOOR] }],
      });
    },
  },
  climber: {
    period: 1.2,
    frame: (k: number) => {
      const hip: P = [62, 64];
      const torso = -16;
      return side({
        hip,
        torso,
        leg: { to: mixP([30, FLOOR - 4], [72, 86], k), s: -1, foot: 70 },
        leg2: { to: mixP([72, 86], [30, FLOOR - 4], k), s: -1, foot: 70 },
        arm: { to: [92, FLOOR], s: 1 },
        props: () => [floorLine],
      });
    },
  },
});

/** How far through the move, 0 to 1 and back, t seconds into the loop. */
export const tempo = (t: number, period: number) => (1 - Math.cos((2 * Math.PI * t) / period)) / 2;

export const hasMove = (key: string) => key in PATTERNS;

// A drawn figure that moves through an exercise at a steady tempo: one loop per pattern of
// movement (squat, hinge, press, pull…), picked from the exercise's pictogram key. Each pattern
// is a function of k, 0 at the start position and 1 at the end; the figure's limbs keep their
// length because joints come from angles or from reaching a hand or foot to a fixed point.
// Drawn on a 150 × 100 grid with the floor at y = 95.

export type P = [number, number];
export type Prop =
  | { t: "line"; pts: number[]; w?: number }
  | { t: "plate"; c: P; r: number; back?: boolean }
  | { t: "bell"; c: P; r: number }
  /** An outlined circle: a wheel, a ball's outline. */
  | { t: "ring"; c: P; r: number }
  /** A free SVG path, drawn as a thin line (a skipping rope). */
  | { t: "path"; d: string }
  /** A filled box held or carried. */
  | { t: "box"; c: P; w: number; h: number }
  /** A kettlebell: the handle in the hand at h, the ball beyond it at angle dir (90 = hanging straight down). */
  | { t: "kb"; h: P; dir: number; r: number };
export type Limb = { a: P; b: P; c: P; d?: P };
export type Frame = {
  head: P;
  /** Neck to hip, or for a front view the shoulders, spine and hips. */
  trunk: number[][];
  near: Limb[];
  far: Limb[];
  props: Prop[];
};
/**
 * period: seconds for one loop. A back-and-forth move goes 0 → 1 → 0 each loop; a cyclic one
 * (pedalling, a swimming stroke, a running stride) runs k from 0 to 1 and starts again.
 */
export type Pattern = { period: number; frame: (k: number) => Frame; cyclic?: boolean };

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

/**
 * A front view: arms at angle ua/fa on the right and mirrored on the left (0 = straight out, 90 = down),
 * unless each arm is given; legs straight, angled out so the feet are `feet` from the middle.
 */
function front(o: {
  x?: number;
  y?: number;
  ua?: number;
  fa?: number;
  armR?: Arm;
  armL?: Arm;
  feet?: number;
  /** How far out each leg is angled, in degrees; overrides `feet`. */
  leg?: number;
  legL?: number;
  props?: (hands: [P, P]) => Prop[];
}): Frame {
  const y = o.y ?? 0;
  const cx = 75 + (o.x ?? 0);
  const shR: P = [cx + 8, 35 + y], shL: P = [cx - 8, 35 + y];
  const hipR: P = [cx + 5, 59 + y], hipL: P = [cx - 5, 59 + y];
  const mirror = (d: number) => 180 - d;
  const armR = arm(shR, o.armR ?? { ua: o.ua ?? 90, fa: o.fa ?? 90 });
  const armL = arm(shL, o.armL ?? { ua: mirror(o.ua ?? 90), fa: mirror(o.fa ?? 90) });
  const spread = o.feet ?? 7;
  const out = (Math.asin(Math.min(1, (spread - 5) / (TH + SH))) * 180) / Math.PI;
  const r = o.leg ?? out, l = o.legL ?? o.leg ?? out;
  const legR = leg(hipR, { th: 90 - r, sh: 90 - r, foot: 0 });
  const legL = leg(hipL, { th: 90 + l, sh: 90 + l, foot: 180 });
  return {
    head: [cx, 27 + y],
    trunk: [[...shL, ...shR], [cx, 31 + y, cx, 59 + y], [...hipL, ...hipR]],
    near: [legR, legL, armR, armL],
    far: [],
    props: o.props?.([armR.c, armL.c]) ?? [],
  };
}

const stand = (x = 75): { hip: P; leg: Leg } => ({ hip: [x, FLOOR - 2 - TH - SH], leg: { to: [x, FLOOR - 2], s: -1 } });
const floorLine: Prop = { t: "line", pts: [-60, FLOOR, 210, FLOOR], w: 1.5 };
const bar = (c: P, r = 7): Prop => ({ t: "plate", c, r });
const bell = (c: P, r = 3.6): Prop => ({ t: "bell", c, r });
const behind = (sh: P, torso: number, by = 3): P => go(sh, torso - 90, by);
/** A kettlebell held at the hand, its ball towards angle dir. */
const kb = (h: P, dir = 90, r = 4.2): Prop => ({ t: "kb", h, dir, r });
/** Where a kettlebell's ball is drawn. */
export const kbBall = (p: { h: P; dir: number; r: number }): P => go(p.h, p.dir, p.r * 1.35);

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
    frame: (k: number) => front({ ua: 86, fa: 86, leg: mix(2, 32, k), legL: 2, props: () => [floorLine] }),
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

// ── Moving about: walking, running, cycling, swimming and the rest ──

const TAU = Math.PI * 2;

/** Every point of a frame moved by dx, dy. */
function shift(f: Frame, dx: number, dy: number): Frame {
  const m = (p: P): P => [p[0] + dx, p[1] + dy];
  const limb = (l: Limb): Limb => ({ a: m(l.a), b: m(l.b), c: m(l.c), d: l.d && m(l.d) });
  return { head: m(f.head), trunk: f.trunk.map((t) => t.map((v, i) => v + (i % 2 ? dy : dx))), near: f.near.map(limb), far: f.far.map(limb), props: f.props };
}

/** Moves a frame up or down so its lowest foot is on the floor. */
function grounded(f: Frame, floor = FLOOR - 1): Frame {
  const feet = [...f.near, ...f.far].filter((l) => l.d).flatMap((l) => [l.c[1], l.d![1]]);
  return feet.length ? shift(f, 0, floor - Math.max(...feet)) : f;
}

const withProps = (f: Frame, props: (f: Frame) => Prop[]): Frame => ({ ...f, props: [...f.props, ...props(f)] });
const hands = (f: Frame): [P, P] => [f.near[1].c, (f.far[1] ?? f.near[1]).c];

/**
 * A stride on the spot, one loop per two steps: thighs swing opposite each other, the knee folds
 * as the leg comes through, the arms swing against the legs.
 */
function gait(ph: number, o: { stride: number; knee: number; swing: number; bend: number; lean?: number; x?: number; arms?: [Arm, Arm] }): Frame {
  const legAt = (q: number): Leg => {
    const sn = Math.sin(TAU * q), cs = Math.cos(TAU * q);
    const th = 90 - o.stride * sn;
    const sh = th + o.knee * Math.max(0, cs);
    return { th, sh, foot: Math.min(sh - 90, 20) };
  };
  const armAt = (q: number): Arm => {
    const ua = 90 + o.swing * Math.sin(TAU * q);
    return { ua: ua - (o.lean ?? 0) * 0.5, fa: ua - o.bend };
  };
  const f = side({
    hip: [o.x ?? 72, 0],
    torso: -90 + (o.lean ?? 0),
    leg: legAt(ph),
    leg2: legAt(ph + 0.5),
    arm: o.arms?.[0] ?? armAt(ph),
    arm2: o.arms?.[1] ?? armAt(ph + 0.5),
  });
  return grounded(f);
}

const walkF = (k: number) => gait(k, { stride: 22, knee: 30, swing: 22, bend: 18 });
const runF = (k: number, lean = 10) => gait(k, { stride: 34, knee: 80, swing: 40, bend: 95, lean });

/**
 * Walking or running up a hill: the steeper it is, the more the body leans in, the higher the knees
 * lift and the harder the arms pump. The legs follow the slope (`tan` of the drawn angle), so the
 * front foot lands higher than the back one.
 */
export function climbFrame(k: number, incline: number, running: boolean, tan = 0): Frame {
  const h = Math.min(1, Math.max(0, incline) / 15);
  const f = running
    ? gait(k, { stride: 34, knee: 80 + 15 * h, swing: 40 + 10 * h, bend: 95, lean: 10 + 12 * h })
    : gait(k, { stride: 22 + 4 * h, knee: 30 + 40 * h, swing: 22 + 16 * h, bend: 18 + 50 * h, lean: 2 + 16 * h });
  if (!tan) return f;
  const up = (q: P): P => [q[0], q[1] - (q[0] - 72) * tan];
  const leg = (l: Limb): Limb => ({ a: l.a, b: up(l.b), c: up(l.c), d: l.d && up(l.d) });
  return { ...f, near: [leg(f.near[0]), ...f.near.slice(1)], far: [leg(f.far[0]), ...f.far.slice(1)] };
}

/** Two points on a pedal crank, half a turn apart. */
const crank = (c: P, r: number, k: number): [P, P] => [go(c, k * 360, r), go(c, k * 360 + 180, r)];

const seat = (x1: number, x2: number, y: number): Prop[] => [{ t: "line", pts: [x1, y, x2, y], w: 4 }];
const stick = (a: P, b: P, w = 1.8): Prop => ({ t: "line", pts: [a[0], a[1], b[0], b[1]], w });
const along = (a: P, b: P, len: number): P => go(a, ang(a, b), len);

Object.assign(PATTERNS, {
  walk: { period: 1.4, cyclic: true, frame: (k: number) => withProps(walkF(k), () => [floorLine]) },
  run: { period: 0.8, cyclic: true, frame: (k: number) => withProps(runF(k), () => [floorLine]) },
  sprintRun: { period: 0.55, cyclic: true, frame: (k: number) => withProps(runF(k, 18), () => [floorLine]) },
  hike: {
    period: 1.6,
    cyclic: true,
    frame: (k: number) =>
      withProps(gait(k, { stride: 22, knee: 34, swing: 16, bend: 30, lean: 12 }), (f) => {
        const sh = [f.trunk[0][2], f.trunk[0][3]] as P, hip = [f.trunk[0][0], f.trunk[0][1]] as P;
        return [floorLine, { t: "box", c: go(mixP(sh, hip, 0.35), ang(hip, sh) - 90, 6), w: 9, h: 15 }];
      }),
  },
  nordic: {
    period: 1.5,
    cyclic: true,
    frame: (k: number) =>
      withProps(gait(k, { stride: 24, knee: 30, swing: 30, bend: 10, lean: 6 }), (f) => {
        const [a, b] = hands(f);
        return [floorLine, stick(a, [a[0] - 14, FLOOR]), stick(b, [b[0] - 14, FLOOR])];
      }),
  },
  treadmill: {
    period: 1.3,
    cyclic: true,
    frame: (k: number) =>
      withProps(gait(k, { stride: 22, knee: 34, swing: 22, bend: 30 }), () => [floorLine, { t: "line", pts: [40, 92, 112, 92, 116, 86], w: 3 }, stick([108, 88], [114, 50], 2.5), stick([114, 50], [98, 52], 2.5)]),
  },
  stairs: {
    period: 1.4,
    cyclic: true,
    frame: (k: number) =>
      withProps(gait(k, { stride: 30, knee: 70, swing: 22, bend: 30, lean: 6 }), (): Prop[] => [floorLine, { t: "line", pts: [86, 95, 86, 86, 102, 86, 102, 77, 118, 77, 118, 68, 140, 68], w: 1.8 }]),
  },
  carry: {
    period: 1.4,
    cyclic: true,
    frame: (k: number) =>
      withProps(gait(k, { stride: 18, knee: 28, swing: 3, bend: 2 }), (f) => {
        const [a, b] = hands(f);
        return [floorLine, bell(a, 4.4), bell(b, 4.4)];
      }),
  },
  sled: {
    period: 0.9,
    cyclic: true,
    frame: (k: number) => {
      const f = gait(k, { stride: 30, knee: 60, swing: 0, bend: 0, lean: 42, x: 60 });
      const sh = [f.trunk[0][2], f.trunk[0][3]] as P;
      const g = side({ hip: [f.trunk[0][0], f.trunk[0][1]], torso: ang([f.trunk[0][0], f.trunk[0][1]], sh), leg: { th: 0, sh: 0 }, arm: { to: [sh[0] + 24, sh[1] + 4], s: 1 } });
      const hand = g.near[1].c;
      return { ...f, near: [f.near[0], g.near[1]], far: [f.far[0], g.near[1]], props: [floorLine, { t: "box", c: [hand[0] + 9, 84], w: 18, h: 18 }, stick(hand, [hand[0] + 4, 76], 2.5)] };
    },
  },
  bike: {
    period: 1.1,
    cyclic: true,
    frame: (k: number) => {
      const c: P = [80, 80];
      const [p1, p2] = crank(c, 8, k);
      return side({
        hip: [66, 54],
        torso: -42,
        leg: { to: go(p1, 180, 2), s: -1, foot: 0 },
        leg2: { to: go(p2, 180, 2), s: -1, foot: 0 },
        arm: { to: [100, 50], s: 1 },
        props: () => [floorLine, { t: "ring", c: [52, 83], r: 11 }, { t: "ring", c: [110, 83], r: 11 }, { t: "line", pts: [52, 83, 66, 58, 80, 80, 52, 83] }, { t: "line", pts: [80, 80, 100, 52, 110, 83] }, stick([98, 50], [104, 48], 2.5), stick([62, 57], [70, 57], 3), stick(p1, p2, 1.2)],
      });
    },
  },
  spinBike: {
    period: 0.9,
    cyclic: true,
    frame: (k: number) => {
      const c: P = [80, 78];
      const [p1, p2] = crank(c, 8, k);
      return side({
        hip: [66, 54],
        torso: -48,
        leg: { to: go(p1, 180, 2), s: -1, foot: 0 },
        leg2: { to: go(p2, 180, 2), s: -1, foot: 0 },
        arm: { to: [98, 46], s: 1 },
        props: () => [floorLine, { t: "line", pts: [66, 58, 76, 92, 104, 92, 98, 48], w: 3 }, { t: "ring", c: [100, 76], r: 9 }, stick([62, 57], [70, 57], 3), stick(p1, p2, 1.2)],
      });
    },
  },
  wheelchair: {
    period: 1.4,
    frame: (k: number) => {
      const c: P = [70, 78];
      return side({
        hip: [66, 70],
        torso: mix(-96, -84, k),
        leg: { th: 2, sh: 90, foot: 0 },
        arm: { to: go(c, mix(-110, -10, k), 15), s: 1 },
        props: () => [floorLine, { t: "ring", c, r: 16 }, { t: "line", pts: [56, 72, 84, 72], w: 3 }, { t: "line", pts: [56, 72, 54, 46], w: 3 }],
      });
    },
  },
  swim: {
    period: 1.6,
    cyclic: true,
    frame: (k: number) => {
      const hip: P = [52, 56];
      const kick = 10 * Math.sin(TAU * k * 3);
      return side({
        hip,
        torso: 4,
        tilt: -14,
        leg: { th: 180 + kick, sh: 182 + kick, foot: 180 },
        leg2: { th: 180 - kick, sh: 182 - kick, foot: 180 },
        arm: { ua: k * 360 - 90, fa: k * 360 - 80 },
        arm2: { ua: k * 360 + 90, fa: k * 360 + 100 },
        props: () => [{ t: "path", d: "M8 50 Q 26 46 44 50 T 80 50 T 116 50 T 142 50" }],
      });
    },
  },
  scuba: {
    period: 1.6,
    cyclic: true,
    frame: (k: number) => {
      const kick = 12 * Math.sin(TAU * k);
      return side({
        hip: [56, 58],
        torso: 0,
        tilt: -18,
        leg: { th: 180 + kick, sh: 186 + kick, foot: 200 },
        leg2: { th: 180 - kick, sh: 186 - kick, foot: 200 },
        arm: { ua: 172, fa: 178 },
        props: () => [{ t: "path", d: "M8 20 Q 26 16 44 20 T 80 20 T 116 20 T 142 20" }, { t: "box", c: [66, 52], w: 14, h: 6 }],
      });
    },
  },
  treadWater: {
    period: 1.6,
    cyclic: true,
    frame: (k: number) => {
      const sw = Math.sin(TAU * k);
      return front({
        y: 4 + sw,
        ua: 24 + 22 * sw,
        fa: 40 + 22 * sw,
        leg: 8 + 8 * sw,
        legL: 8 - 8 * sw,
        props: () => [{ t: "path", d: "M8 46 Q 26 42 44 46 T 80 46 T 116 46 T 142 46" }],
      });
    },
  },
  rowErg: {
    period: 2.2,
    frame: (k: number) => {
      // Catch (k = 0): knees up, leaning in. Finish (k = 1): legs long, leaning back, handle at the ribs.
      const foot: P = [106, 84];
      const legs = Math.min(1, k * 1.5);
      const back = Math.max(0, k * 1.6 - 0.4);
      const hip: P = [mix(80, 66, legs), 82];
      const torso = mix(-58, -112, Math.min(1, back * 1.1));
      const sh = go(hip, torso, T);
      const reachK = Math.max(0, k * 2 - 1);
      const hand = mixP(go(sh, torso + 90, 22), go(sh, 90, 9), reachK);
      const f = side({ hip, torso, leg: { to: foot, s: -1, foot: -70 }, arm: { to: hand, s: 1 } });
      return withProps(f, (g) => [floorLine, { t: "line", pts: [44, 87, 124, 87], w: 3 }, stick(g.near[1].c, [118, 74]), { t: "ring", c: [120, 74], r: 6 }]);
    },
  },
  paddle: {
    period: 1.8,
    frame: (k: number) => {
      const hip: P = [64, 76];
      const torso = mix(-80, -100, k);
      const sh = go(hip, torso, T);
      const top = mixP([sh[0] + 4, sh[1] - 8], [sh[0] - 6, sh[1] - 4], k);
      const low = mixP([sh[0] + 22, sh[1] + 10], [sh[0] - 8, sh[1] + 14], k);
      const f = side({ hip, torso, leg: { th: 4, sh: 0, foot: -80 }, arm: { to: low, s: 1 }, arm2: { to: top, s: 1 } });
      const tip = along(top, low, 46);
      return withProps(f, () => [{ t: "path", d: "M30 80 Q 70 94 124 80" }, stick(go(top, ang(low, top), 4), tip, 2), { t: "line", pts: [tip[0] - 1, tip[1] - 4, tip[0] + 1, tip[1] + 4], w: 4 }]);
    },
  },
  jumpRope: {
    period: 0.5,
    cyclic: true,
    frame: (k: number) => {
      const lift = Math.max(0, Math.sin(TAU * k)) * 5;
      const f = shift(side({ ...stand(), leg2: { to: [70, FLOOR - 2], s: -1 }, torso: -90, arm: { ua: 100, fa: 30 }, arm2: { ua: 96, fa: 26 } }), 0, -lift);
      const h = f.near[1].c;
      // The rope's far end goes round the body; it leaves and comes back to the hands in a loop.
      const c: P = [74, 54];
      const a = k * 360 + 90;
      const p = go(c, a, 44);
      const c1 = go(c, a - 50, 52), c2 = go(c, a + 50, 52);
      const n = (q: P) => `${q[0].toFixed(1)} ${Math.min(FLOOR, q[1]).toFixed(1)}`;
      return withProps(f, () => [floorLine, { t: "path", d: `M${n(h)} Q ${n(c1)} ${n(p)} Q ${n(c2)} ${n(h)}` }]);
    },
  },
  dance: {
    period: 1.6,
    cyclic: true,
    frame: (k: number) => {
      const sw = Math.sin(TAU * k), up = Math.cos(TAU * k);
      return front({
        x: 5 * sw,
        y: Math.abs(sw) * -1.5 + 1.5,
        armR: { ua: -40 + 70 * up, fa: -70 + 80 * up },
        armL: { ua: 220 - 70 * up, fa: 250 - 80 * up },
        leg: 6 + 8 * Math.max(0, sw),
        legL: 6 + 8 * Math.max(0, -sw),
        props: () => [floorLine],
      });
    },
  },
  taiChi: {
    period: 6,
    frame: (k: number) => front({ y: 3 * k, ua: mix(80, 10, k), fa: mix(84, 0, k), feet: 12, props: () => [floorLine] }),
  },
  yogaFlow: {
    period: 6,
    frame: (k: number) => {
      // Reach up tall, then fold forward to the toes.
      const s = stand(68);
      const torso = mix(-92, 40, k);
      return side({ ...s, torso, arm: { ua: torso + mix(-4, 44, k), fa: torso + mix(-4, 46, k) }, props: () => [floorLine] });
    },
  },
  meditate: {
    period: 5,
    frame: (k: number) => {
      const hip: P = [72, 86];
      return side({
        hip,
        torso: -90,
        tilt: 0,
        leg: { th: 10, sh: 168, foot: 160 },
        leg2: { th: 4, sh: 172, foot: 150 },
        arm: { to: [86, 82 - k * 2], s: -1 },
        props: () => [floorLine],
      }) as Frame;
    },
  },
  punch: {
    period: 1.1,
    frame: (k: number) => {
      const st = stand(66);
      const sh = go(st.hip, -84, T);
      return side({
        ...st,
        leg: { to: [80, FLOOR - 2], s: -1 },
        leg2: { to: [56, FLOOR - 2], s: -1, foot: 0 },
        torso: -84,
        arm: { to: mixP([sh[0] + 9, sh[1] - 4], [sh[0] + 25, sh[1] - 2], k), s: 1 },
        arm2: { to: [sh[0] + 6, sh[1] - 7], s: 1 },
        props: () => [floorLine],
      });
    },
  },
  kick: {
    period: 1.4,
    frame: (k: number) => {
      const st = stand(64);
      const sh = go(st.hip, mix(-90, -110, k), T);
      const th = mix(92, -6, k);
      return side({
        hip: st.hip,
        leg2: st.leg,
        torso: mix(-90, -110, k),
        leg: { th, sh: mix(130, -6, k), foot: th - 70 },
        arm: { to: [sh[0] + 7, sh[1] - 6], s: 1 },
        arm2: { to: [sh[0] + 4, sh[1] + 2], s: 1 },
        props: () => [floorLine],
      });
    },
  },
  grapple: {
    period: 1.8,
    frame: (k: number) =>
      side({
        hip: [mix(66, 72, k), 64],
        torso: -40,
        leg: { to: [86, FLOOR - 2], s: -1 },
        leg2: { to: [54, FLOOR - 2], s: -1 },
        arm: { ua: mix(10, 30, k), fa: mix(-10, 20, k) },
        arm2: { ua: mix(40, 20, k), fa: mix(10, -10, k) },
        props: () => [floorLine],
      }),
  },
  fence: {
    period: 1.6,
    frame: (k: number) => {
      const hip: P = [mix(64, 72, k), mix(58, 66, k)];
      const sh = go(hip, -84, T);
      const f = side({
        hip,
        torso: -84,
        leg: { to: [mix(80, 98, k), FLOOR - 2], s: -1 },
        leg2: { to: [48, FLOOR - 2], s: -1, foot: -20 },
        arm: { to: mixP([sh[0] + 14, sh[1] + 8], [sh[0] + 25, sh[1] + 1], k), s: 1 },
        arm2: { ua: -150, fa: -100 },
      });
      return withProps(f, (g) => [floorLine, stick(g.near[1].c, along(g.near[1].b, g.near[1].c, 46), 1.6)]);
    },
  },
  racket: {
    period: 1.5,
    frame: (k: number) => {
      const hip: P = [mix(66, 72, k), 59];
      const sh = go(hip, mix(-96, -80, k), T);
      const f = side({
        hip,
        torso: mix(-96, -80, k),
        leg: { to: [86, FLOOR - 2], s: -1 },
        leg2: { to: [56, FLOOR - 2], s: -1 },
        arm: { ua: mix(190, -20, k), fa: mix(200, -40, k) },
        arm2: { to: [sh[0] + mix(14, 4, k), sh[1] + 6], s: 1 },
      });
      const h = f.near[1].c;
      const tip = go(h, mix(170, -60, k), 14);
      return withProps(f, () => [floorLine, stick(h, tip, 1.8), { t: "ring", c: go(tip, mix(170, -60, k), 4), r: 4 }]);
    },
  },
  overhead: {
    period: 1.4,
    frame: (k: number) => {
      const s = stand(70);
      const f = side({ ...s, leg2: { to: [60, FLOOR - 2], s: -1 }, torso: mix(-104, -76, k), arm: { ua: mix(-150, -20, k), fa: mix(-200, -30, k) }, arm2: { ua: mix(-60, 100, k), fa: mix(-60, 90, k) } });
      const h = f.near[1].c;
      const tip = go(h, mix(-200, -30, k), 14);
      return withProps(f, () => [floorLine, stick(h, tip, 1.8), { t: "ring", c: go(tip, mix(-200, -30, k), 4), r: 4 }]);
    },
  },
  throwBall: {
    period: 1.5,
    frame: (k: number) => {
      const hip: P = [mix(64, 74, k), 58];
      const f = side({
        hip,
        torso: mix(-104, -74, k),
        leg: { to: [86, FLOOR - 2], s: -1 },
        leg2: { to: [54, FLOOR - 2], s: -1 },
        arm: { ua: mix(-170, -10, k), fa: mix(-130, 10, k) },
        arm2: { ua: mix(10, 110, k), fa: mix(0, 100, k) },
      });
      const ball = k < 0.75 ? f.near[1].c : go(f.near[1].c, -10, (k - 0.75) * 120);
      return withProps(f, () => [floorLine, { t: "plate", c: ball, r: 3.5 }]);
    },
  },
  bowl: {
    period: 2,
    frame: (k: number) => {
      const hip: P = [mix(60, 74, k), mix(58, 64, k)];
      const f = side({
        hip,
        torso: mix(-80, -60, k),
        leg: { to: [mix(74, 94, k), FLOOR - 2], s: -1 },
        leg2: { to: [50, FLOOR - 2], s: -1, foot: -10 },
        arm: { ua: mix(150, 40, k), fa: mix(150, 30, k) },
        arm2: { ua: mix(20, -30, k), fa: mix(10, -40, k) },
      });
      return withProps(f, (g) => [floorLine, { t: "plate", c: g.near[1].c, r: 4.5 }]);
    },
  },
  bat: {
    period: 1.6,
    frame: (k: number) => {
      const s = stand(70);
      const sh = go(s.hip, -88, T);
      const a = mix(-150, 20, k);
      const h = go(sh, a + 60, 16);
      const f = side({ ...s, leg2: { to: [58, FLOOR - 2], s: -1 }, torso: mix(-96, -84, k), arm: { to: h, s: 1 }, arm2: { to: h, s: 1 } });
      const hand = f.near[1].c;
      return withProps(f, () => [floorLine, stick(hand, go(hand, a, 30), 2.4)]);
    },
  },
  golf: {
    period: 2.2,
    frame: (k: number) => {
      const hip: P = [70, 60];
      const torso = -66;
      const sh = go(hip, torso, T);
      const a = mix(-110, 110, k);
      const h = go(sh, mix(160, 70, k), 20);
      const f = side({ hip, torso, leg: { to: [80, FLOOR - 2], s: -1 }, leg2: { to: [64, FLOOR - 2], s: -1 }, arm: { to: h, s: 1 }, arm2: { to: h, s: 1 } });
      const hand = f.near[1].c;
      return withProps(f, () => [floorLine, stick(hand, go(hand, a, 32), 1.8)]);
    },
  },
  kickBall: {
    period: 1.6,
    frame: (k: number) => {
      const st = stand(62);
      const th = mix(130, 30, k);
      const f = side({ hip: st.hip, leg2: st.leg, torso: mix(-84, -100, k), leg: { th, sh: mix(160, 40, k), foot: mix(80, 10, k) }, arm: { ua: mix(40, 140, k), fa: mix(40, 140, k) }, arm2: { ua: mix(130, 30, k), fa: mix(120, 20, k) } });
      const ball: P = k < 0.6 ? [86, FLOOR - 5] : [86 + (k - 0.6) * 120, FLOOR - 5 - (k - 0.6) * 80];
      return withProps(f, () => [floorLine, { t: "ring", c: ball, r: 5 }]);
    },
  },
  shoot: {
    period: 1.8,
    frame: (k: number) => {
      const up = Math.max(0, k * 1.4 - 0.4);
      const hip = mixP([70, 66], [74, 55], Math.min(1, k * 1.4));
      const torso = mix(-74, -94, Math.min(1, k * 1.4));
      const sh = go(hip, torso, T);
      const hand = mixP([sh[0] + 10, sh[1] - 2], [sh[0] + 8, sh[1] - 21], up);
      const f = side({ hip, torso, leg: { to: [76, mix(FLOOR - 2, FLOOR - 10, up)], s: -1, foot: mix(0, 40, up) }, arm: { to: hand, s: 1 }, arm2: { to: hand, s: 1 } });
      return withProps(f, (g) => [floorLine, { t: "ring", c: go(g.near[1].c, -60, 5), r: 5 }]);
    },
  },
  climb: {
    period: 2.4,
    cyclic: true,
    frame: (k: number) => {
      const sw = Math.sin(TAU * k);
      const hip: P = [76, 58 + sw];
      return side({
        hip,
        torso: -92,
        leg: { to: [92, 86 - 8 * Math.max(0, sw)], s: -1, foot: 0 },
        leg2: { to: [92, 86 - 8 * Math.max(0, -sw)], s: -1, foot: 0 },
        arm: { to: [94, 14 - 6 * Math.max(0, sw)], s: 1 },
        arm2: { to: [94, 24 - 6 * Math.max(0, -sw)], s: 1 },
        props: () => [{ t: "line", pts: [98, 4, 98, 98], w: 3 }, { t: "plate", c: [96, 12], r: 2.2 }, { t: "plate", c: [96, 30], r: 2.2 }, { t: "plate", c: [96, 70], r: 2.2 }],
      });
    },
  },
  ski: {
    period: 1.8,
    frame: (k: number) => {
      const hip: P = [70, mix(62, 66, k)];
      const f = side({
        hip,
        torso: -62,
        leg: { to: [82, FLOOR - 3], s: -1, foot: 0 },
        leg2: { to: [78, FLOOR - 3], s: -1, foot: 0 },
        arm: { ua: mix(60, 100, k), fa: mix(0, 20, k) },
      });
      return withProps(f, (g) => [{ t: "line", pts: [50, FLOOR - 1, 112, FLOOR - 1, 116, FLOOR - 4], w: 2.5 }, stick(g.near[1].c, [g.near[1].c[0] - mix(-4, 14, k), FLOOR - 2], 1.4)]);
    },
  },
  board: {
    period: 2.4,
    frame: (k: number) => {
      const hip: P = [mix(72, 76, k), 64];
      const f = side({ hip, torso: mix(-70, -80, k), leg: { to: [90, FLOOR - 6], s: -1, foot: 0 }, leg2: { to: [60, FLOOR - 6], s: -1, foot: 0 }, arm: { ua: mix(-10, 10, k), fa: mix(-10, 10, k) }, arm2: { ua: mix(170, 190, k), fa: mix(170, 190, k) } });
      return withProps(f, () => [{ t: "path", d: `M44 ${FLOOR - 3} L110 ${FLOOR - 3} Q 116 ${FLOOR - 3} 118 ${FLOOR - 7}` }]);
    },
  },
  skate: {
    period: 1.6,
    cyclic: true,
    frame: (k: number) => {
      const sw = Math.sin(TAU * k);
      return front({ x: -6 * sw, y: 3, ua: 70 - 40 * sw, fa: 70 - 40 * sw, armL: { ua: 110 - 40 * sw, fa: 110 - 40 * sw }, leg: 4 + 22 * Math.max(0, sw), legL: 4 + 22 * Math.max(0, -sw), props: () => [floorLine] });
    },
  },
  ride: {
    period: 0.9,
    frame: (k: number) => {
      const hip: P = [70, 52 - 2 * k];
      return side({
        hip,
        torso: -80,
        leg: { to: [80, 80], s: -1, foot: 0 },
        arm: { to: [90, 50], s: 1 },
        props: () => [floorLine, { t: "path", d: "M44 64 Q 70 52 96 60 L 106 42 M 50 66 L 48 95 M 92 66 L 94 95" }],
      });
    },
  },
  scoot: {
    period: 1.4,
    cyclic: true,
    frame: (k: number) => {
      const sw = Math.sin(TAU * k);
      const f = side({ hip: [74, 56], torso: -84, leg: { to: [78, FLOOR - 6], s: -1, foot: 0 }, leg2: { th: 100 + 30 * sw, sh: 110 + 30 * sw, foot: 10 }, arm: { to: [96, 42], s: 1 } });
      return withProps(grounded(f, FLOOR - 1), () => [floorLine, { t: "line", pts: [60, FLOOR - 3, 100, FLOOR - 3, 98, 40, 92, 40], w: 2 }]);
    },
  },
  counter: {
    period: 1.8,
    cyclic: true,
    frame: (k: number) => {
      const st = stand(62);
      const sh = go(st.hip, -84, T);
      const c: P = [sh[0] + 18, sh[1] + 20];
      return side({ ...st, torso: -84, arm: { to: go(c, k * 360, 4), s: 1 }, arm2: { to: go(c, k * 360 + 180, 3), s: 1 }, props: () => [floorLine, { t: "line", pts: [78, 64, 116, 64], w: 3 }, { t: "line", pts: [110, 64, 110, FLOOR] }] });
    },
  },
  sitTable: {
    period: 2.4,
    frame: (k: number) =>
      side({
        hip: [62, 72],
        torso: -92,
        leg: { th: 0, sh: 90, foot: 0 },
        arm: { to: [86, mix(62, 58, k)], s: 1 },
        props: () => [floorLine, ...seat(52, 70, 76), { t: "line", pts: [54, 76, 54, FLOOR] }, { t: "line", pts: [80, 64, 120, 64], w: 3 }, { t: "line", pts: [112, 64, 112, FLOOR] }],
      }),
  },
  dig: {
    period: 2,
    frame: (k: number) => {
      const hip = mixP([60, 64], [66, 58], k);
      const torso = mix(-30, -80, k);
      const sh = go(hip, torso, T);
      const blade = mixP([96, 92], [92, 66], k);
      const grip = along(blade, sh, 14);
      const f = side({ hip, torso, leg: { to: [74, FLOOR - 2], s: -1 }, leg2: { to: [56, FLOOR - 2], s: -1 }, arm: { to: grip, s: 1 }, arm2: { to: along(blade, sh, 26), s: 1 } });
      return withProps(f, () => [floorLine, stick(blade, along(blade, sh, 34), 1.8), { t: "line", pts: [blade[0] - 2, blade[1] - 3, blade[0] + 2, blade[1] + 3], w: 4 }]);
    },
  },
  liftBox: {
    period: 3,
    frame: (k: number) => {
      const hip = mixP([60, 74], [72, 57], k);
      const torso = mix(-50, -88, k);
      const sh = go(hip, torso, T);
      const c: P = mixP([88, 84], [sh[0] + 13, sh[1] + 16], k);
      return side({ hip, torso, leg: { to: [76, FLOOR - 2], s: -1 }, arm: { to: [c[0] - 2, c[1]], s: 1 }, props: () => [floorLine, { t: "box", c, w: 16, h: 14 }] });
    },
  },
  fish: {
    period: 2.4,
    frame: (k: number) => {
      const s = stand(66);
      const f = side({ ...s, torso: mix(-96, -84, k), arm: { ua: mix(-120, 20, k), fa: mix(-110, -20, k) } });
      const h = f.near[1].c;
      const tip = go(h, mix(-110, -30, k), 34);
      return withProps(f, () => [floorLine, stick(h, tip, 1.4), { t: "path", d: `M${tip[0].toFixed(1)} ${tip[1].toFixed(1)} Q ${(tip[0] + 18).toFixed(1)} ${(tip[1] + 10).toFixed(1)} 136 ${FLOOR}` }]);
    },
  },
  archery: {
    period: 3,
    frame: (k: number) => {
      const s = stand(62);
      const sh = go(s.hip, -90, T);
      const bow: P = [sh[0] + 25, sh[1] + 1];
      const pull: P = mixP([sh[0] + 22, sh[1] + 1], [sh[0] + 2, sh[1] - 1], k);
      const f = side({ ...s, torso: -90, arm: { to: bow, s: 1 }, arm2: { to: pull, s: -1 } });
      return withProps(f, () => [floorLine, { t: "path", d: `M${bow[0]} ${bow[1] - 16} Q ${bow[0] + 10} ${bow[1]} ${bow[0]} ${bow[1] + 16}` }, { t: "line", pts: [bow[0], bow[1] - 16, pull[0], pull[1], bow[0], bow[1] + 16], w: 0.8 }]);
    },
  },
  // ── More gym moves ──
  woodchop: {
    period: 2,
    frame: (k: number) => {
      const h = mixP([104, 18], [56, 70], k);
      return front({ y: 2 * k, armR: { to: h, s: -1 }, armL: { to: h, s: -1 }, feet: 14, props: ([a]) => [floorLine, bell(a, 4.4)] });
    },
  },
  stretch: {
    period: 5,
    frame: (k: number) => {
      // A slow reach over to one side and back.
      const lean = mix(0, 24, k);
      const f = front({ ua: 90, fa: 90, feet: 12 });
      const piv: P = [75, 59];
      const rot = (p: P): P => {
        const a = (lean * Math.PI) / 180, dx = p[0] - piv[0], dy = p[1] - piv[1];
        return [piv[0] + dx * Math.cos(a) - dy * Math.sin(a), piv[1] + dx * Math.sin(a) + dy * Math.cos(a)];
      };
      const shR: P = rot([83, 35]), shL: P = rot([67, 35]);
      const armL = arm(shL, { ua: -90 + lean - 10, fa: -90 + lean + 30 });
      const armR = arm(shR, { ua: 90 + lean, fa: 90 + lean });
      return { ...f, head: rot([75, 27]), trunk: [[...shL, ...shR], [...rot([75, 31]), 75, 59], f.trunk[2]], near: [f.near[0], f.near[1], armR, armL], props: [floorLine] };
    },
  },
  wrist: {
    period: 1.6,
    frame: (k: number) =>
      side({
        hip: [62, 72],
        torso: -84,
        leg: { th: 0, sh: 90, foot: 0 },
        arm: { ua: 76, fa: mix(-20, 4, k) },
        props: ({ hand }) => [floorLine, ...seat(52, 72, 76), { t: "line", pts: [56, 76, 56, FLOOR] }, bell(hand, 4)],
      }),
  },
  plank: {
    period: 3.2,
    frame: (k: number) => {
      const ankle: P = [32, FLOOR - 4];
      const lean = mix(-14, -11, k);
      const hip = go(ankle, lean, TH + SH);
      const sh = go(hip, lean, T);
      return side({ hip, torso: lean, leg: { to: ankle, s: -1, foot: 70 }, arm: { to: [sh[0] + 9, FLOOR - 1], s: 1 }, props: () => [floorLine] });
    },
  },
  hang: {
    period: 3,
    frame: (k: number) => {
      const sway = mix(-5, 5, k);
      const handP: P = [76, 9];
      const sh = go(handP, 90 + sway, UA + FA - 0.2);
      const torso = -90 + sway;
      const hip = go(sh, torso + 180, T);
      return side({ hip, torso, leg: { th: 90 + sway, sh: 94 + sway, foot: 70 }, arm: { to: handP, s: -1 }, props: () => [{ t: "line", pts: [40, 9, 112, 9], w: 2.5 }] });
    },
  },
  slam: {
    period: 1.6,
    frame: (k: number) => {
      const hip = mixP([72, 57], [62, 64], k);
      const torso = mix(-92, -30, k);
      const f = side({ hip, torso, leg: { to: [76, FLOOR - 2], s: -1 }, arm: { ua: mix(-100, 80, k), fa: mix(-96, 86, k) } });
      return withProps(f, (g) => [floorLine, { t: "plate", c: go(g.near[1].c, mix(-96, 86, k), 4), r: 5 }]);
    },
  },
  handstand: {
    period: 3,
    frame: (k: number) => {
      const handP: P = [78, FLOOR - 1];
      const sh: P = [76, mix(FLOOR - 25, FLOOR - 13, k)];
      const hip: P = [sh[0] + 1, sh[1] - T];
      return side({ hip, torso: ang(hip, sh), tilt: 0, leg: { th: -90, sh: -90, foot: 0 }, arm: { to: handP, s: -1 }, props: () => [floorLine, { t: "line", pts: [96, 4, 96, FLOOR], w: 3 }] });
    },
  },
  battleRopes: {
    period: 0.7,
    cyclic: true,
    frame: (k: number) => {
      const sw = Math.sin(TAU * k);
      const f = side({ hip: [62, 64], torso: -70, leg: { to: [74, FLOOR - 2], s: -1 }, leg2: { to: [52, FLOOR - 2], s: -1 }, arm: { ua: 40 + 20 * sw, fa: 0 + 26 * sw }, arm2: { ua: 40 - 20 * sw, fa: 0 - 26 * sw } });
      const [a, b] = hands(f);
      const wave = (h: P, ph: number) => `M${h[0].toFixed(1)} ${h[1].toFixed(1)} Q ${(h[0] + 14).toFixed(1)} ${(h[1] + 14 * Math.sin(TAU * (k + ph))).toFixed(1)} ${(h[0] + 28).toFixed(1)} ${(h[1] + 6).toFixed(1)} T 138 86`;
      return withProps(f, () => [floorLine, { t: "path", d: wave(a, 0) }, { t: "path", d: wave(b, 0.5) }, { t: "line", pts: [138, 80, 138, FLOOR], w: 3 }]);
    },
  },
  skiErg: {
    period: 2,
    frame: (k: number) => {
      const hip = mixP([72, 57], [64, 62], k);
      const torso = mix(-92, -40, k);
      const f = side({ hip, torso, leg: { to: [76, FLOOR - 2], s: -1 }, arm: { ua: mix(-70, 100, k), fa: mix(-70, 110, k) } });
      return withProps(f, (g) => [floorLine, stick(g.near[1].c, [108, 8], 1.2), { t: "line", pts: [110, 4, 110, FLOOR], w: 3 }]);
    },
  },
});

// A seated twist: leaning back with the knees up, the weight goes from one hip to the other.
PATTERNS.seatedTwist = {
  period: 2,
  frame: (k: number) => {
    const hip: P = [66, FLOOR - 4];
    const torso = mix(-114, -104, k);
    const sh = go(hip, torso, T);
    // Seen from the side, turning to one side then the other brings the weight close in, then out in front.
    const hand: P = [mix(sh[0] + 6, sh[0] + 20, k), mix(sh[1] + 16, sh[1] + 12, k)];
    return side({ hip, torso, leg: { to: [92, FLOOR - 9], s: -1, foot: 0 }, arm: { to: hand, s: 1 }, arm2: { to: hand, s: 1 }, props: () => [floorLine, bell(hand, 4.4)] });
  },
};

// The push pattern holds a handle (a vacuum, a mower, a trolley) out in front while walking.
PATTERNS.push = {
  period: 1.6,
  cyclic: true,
  frame: (k: number) => {
    const g = gait(k, { stride: 18, knee: 26, swing: 0, bend: 0, lean: 8, x: 60 });
    const sh: P = [g.trunk[0][2], g.trunk[0][3]];
    const grip: P = [sh[0] + 18 + 3 * Math.sin(TAU * k * 2), sh[1] + 18];
    const a = arm(sh, { to: grip, s: 1 });
    const end: P = [grip[0] + 26, FLOOR - 1];
    return { ...g, near: [g.near[0], a], far: [g.far[0], a], props: [floorLine, stick(grip, end, 2), { t: "box", c: [end[0] + 3, FLOOR - 4], w: 14, h: 6 }] };
  },
};

/** Which move to show for each icon key that doesn't have its own. */
const ALIAS: Record<string, string> = {
  // Gym
  twist: "woodchop",
  sprint: "sprintRun",
  // Getting about
  trailRun: "run",
  hiking: "hike",
  mountain: "hike",
  compass: "walk",
  dog: "walk",
  delivery: "walk",
  nordicWalk: "nordic",
  nordicSki: "nordic",
  snowshoe: "nordic",
  elliptical: "nordic",
  mountainBike: "bike",
  eBike: "bike",
  rowing: "paddle",
  kayak: "paddle",
  sailing: "paddle",
  pool: "treadWater",
  waterPolo: "treadWater",
  diving: "shoot",
  surf: "board",
  kitesurf: "board",
  snowboard: "board",
  skateboard: "scoot",
  scooter: "scoot",
  iceSkate: "skate",
  rollerSkate: "skate",
  jetSki: "ride",
  horse: "ride",
  ropeClimb: "climb",
  climbing: "climb",
  caving: "climb",
  // Classes and mind-body
  aerobics: "dance",
  lionDance: "dance",
  ballet: "dance",
  gymnastics: "jump",
  yoga: "yogaFlow",
  stretching: "stretch",
  pilates: "legRaise",
  meditation: "meditate",
  // Combat
  boxing: "punch",
  punchingBag: "punch",
  videoGame: "punch",
  martialArts: "kick",
  wrestling: "grapple",
  kabaddi: "grapple",
  // Sports
  badminton: "overhead",
  volleyball: "shoot",
  basketball: "shoot",
  tennis: "racket",
  squash: "racket",
  pingPong: "racket",
  baseball: "bat",
  cricket: "bat",
  hockey: "bat",
  iceHockey: "bat",
  soccer: "kickBall",
  takraw: "kickBall",
  rugby: "throwBall",
  americanFootball: "throwBall",
  handball: "throwBall",
  frisbee: "throwBall",
  darts: "throwBall",
  top: "throwBall",
  trophy: "throwBall",
  bowling: "bowl",
  fencing: "fence",
  kite: "fish",
  fishing: "fish",
  // Everyday
  house: "counter",
  cleaning: "push",
  vacuum: "push",
  mowing: "push",
  shopping: "push",
  child: "liftBox",
  caregiving: "liftBox",
  boxes: "liftBox",
  gardening: "dig",
  shovel: "dig",
  tools: "dig",
  cooking: "counter",
  dishes: "counter",
  laundry: "counter",
  car: "counter",
  store: "counter",
  desk: "counter",
  billiards: "counter",
  boardGame: "sitTable",
};

/** Exercises whose name calls for a different move from their icon's. */

// Kettlebell moves. Each is a few key poses, eased from one to the next; the bell is drawn with
// its handle in the hand and the ball where it really sits (hanging, in the rack, on the forearm).
type KbPose = { hip: P; torso: number; ua: number; fa: number; dir: number; foot?: P; leg2?: P; hand2?: P };
const ease = (x: number) => x * x * (3 - 2 * x);
/** The pose at k (0–1) along a list of key poses spread evenly. */
function kbPose(k: number, poses: KbPose[]): KbPose {
  const n = poses.length - 1;
  const at = Math.min(n - 1e-9, Math.max(0, k) * n);
  const i = Math.floor(at);
  const f = ease(at - i);
  const a = poses[i], b = poses[i + 1];
  const opt = (x?: P, y?: P) => (x && y ? mixP(x, y, f) : (x ?? y));
  return {
    hip: mixP(a.hip, b.hip, f),
    torso: mix(a.torso, b.torso, f),
    ua: mix(a.ua, b.ua, f),
    fa: mix(a.fa, b.fa, f),
    dir: mix(a.dir, b.dir, f),
    foot: opt(a.foot, b.foot),
    leg2: opt(a.leg2, b.leg2),
    hand2: opt(a.hand2, b.hand2),
  };
}
/** A side-view kettlebell pose: feet planted at foot (and leg2), the bell in the near hand. */
function kbFrame(p: KbPose, extra: Prop[] = []): Frame {
  const foot = p.foot ?? [74, FLOOR - 2];
  return side({
    hip: p.hip,
    torso: p.torso,
    leg: { to: foot, s: -1 },
    ...(p.leg2 ? { leg2: { to: p.leg2, s: -1 } } : {}),
    arm: { ua: p.ua, fa: p.fa },
    ...(p.hand2 ? { arm2: { to: p.hand2, s: 1 } } : {}),
    props: ({ hand }) => [floorLine, ...extra, kb(hand, p.dir)],
  });
}
// The arm in the rack: elbow down by the ribs, forearm up, the ball resting on the back of the wrist.
const rack = (hip: P, torso: number, foot?: P): KbPose => ({ hip, torso, ua: torso + 172, fa: torso + 8, dir: torso + 215, foot });
// Locked out overhead, just in front of the head, the ball on the back of the forearm.
const lockout = (hip: P, torso: number, foot?: P): KbPose => ({ hip, torso, ua: -80, fa: -84, dir: 125, foot });
// The hike: hinged over, the bell back between the legs.
const hike: KbPose = { hip: [60, 64], torso: -32, ua: 112, fa: 114, dir: 113 };
const tall: P = [74, 57];

Object.assign(PATTERNS, {
  kbSwing: { period: 2, frame: (k: number) => kbFrame(kbPose(k, [hike, { hip: [70, 58], torso: -80, ua: 40, fa: 40, dir: 40 }, { hip: tall, torso: -90, ua: -4, fa: -6, dir: -6 }])) },
  kbGoblet: {
    period: 3.2,
    frame: (k: number) => {
      // Both hands on the horns at the chest, ball hanging just below; sit straight down between the knees.
      const hip = mixP(tall, [60, 76], ease(k));
      const torso = mix(-90, -70, ease(k));
      const sh = go(hip, torso, T);
      const h = go(go(sh, torso + 180, 6), torso + 90, 7);
      return side({ hip, torso, leg: { to: [77, FLOOR - 2], s: -1 }, arm: { to: h, s: 1 }, props: () => [floorLine, kb(h, 90, 4.4)] });
    },
  },
  kbDeadlift: {
    period: 3.2,
    frame: (k: number) => {
      // Hips back, chest over the bell, which sits on the floor between the feet; stand up tall.
      const hip = mixP([57, 66], tall, ease(k));
      const torso = mix(-28, -90, ease(k));
      return side({ hip, torso, leg: { to: [74, FLOOR - 2], s: -1 }, arm: { ua: 90, fa: 90 }, props: ({ hand }) => [floorLine, kb(hand, 90, 4.4)] });
    },
  },
  kbClean: { period: 2.4, frame: (k: number) => kbFrame(kbPose(k, [hike, { hip: [72, 57], torso: -86, ua: 75, fa: 30, dir: 100 }, rack(tall, -90)])) },
  kbPress: { period: 2.8, frame: (k: number) => kbFrame(kbPose(k, [rack(tall, -90), { hip: tall, torso: -90, ua: -30, fa: -85, dir: 150 }, lockout(tall, -90)])) },
  kbPushPress: { period: 2.2, frame: (k: number) => kbFrame(kbPose(k, [rack(tall, -90), rack([73, 62], -90), lockout(tall, -90)])) },
  kbCleanPress: { period: 3.4, frame: (k: number) => kbFrame(kbPose(k, [hike, { hip: [72, 57], torso: -86, ua: 75, fa: 30, dir: 100 }, rack(tall, -90), lockout(tall, -90)])) },
  kbSnatch: { period: 2.6, frame: (k: number) => kbFrame(kbPose(k, [hike, { hip: [72, 57], torso: -86, ua: -10, fa: -40, dir: 60 }, lockout(tall, -90)])) },
  kbHighPull: { period: 2.2, frame: (k: number) => kbFrame(kbPose(k, [hike, { hip: [70, 58], torso: -80, ua: 40, fa: 40, dir: 90 }, { hip: tall, torso: -88, ua: -165, fa: 10, dir: 90 }])) },
  kbFrontSquat: { period: 3.2, frame: (k: number) => kbFrame(kbPose(k, [rack(tall, -90, [77, FLOOR - 2]), rack([60, 76], -70, [77, FLOOR - 2])])) },
  kbThruster: { period: 2.8, frame: (k: number) => kbFrame(kbPose(k, [rack([60, 76], -70, [77, FLOOR - 2]), rack(tall, -90, [77, FLOOR - 2]), lockout(tall, -90, [77, FLOOR - 2])])) },
  kbRow: {
    period: 2.6,
    frame: (k: number) => {
      // Hinged over, free hand on the knee; pull the elbow up past the ribs.
      const p: KbPose = { hip: [60, 62], torso: -22, ua: mix(90, 200, ease(k)), fa: 90, dir: 90 };
      return kbFrame(p);
    },
  },
  kbFloorPress: {
    period: 2.8,
    frame: (k: number) => {
      // Lying on the floor, knees up; the upper arm touches the floor at the bottom.
      const hip: P = [84, FLOOR - 4];
      const torso = 182;
      return side({
        hip,
        torso,
        leg: { to: [100, FLOOR - 2], s: -1 },
        arm: { ua: mix(8, -90, ease(k)), fa: mix(-84, -90, ease(k)) },
        props: ({ hand }) => [floorLine, kb(hand, mix(60, 115, ease(k)))],
      });
    },
  },
  kbLunge: {
    period: 3.2,
    frame: (k: number) => {
      // Bell in the rack; step back and drop the back knee towards the floor.
      const hip = mixP([72, 57], [68, 71], ease(k));
      const torso = -90;
      const r = rack(hip, torso);
      return side({
        hip,
        torso,
        leg: { to: [88, FLOOR - 2], s: -1 },
        leg2: { to: mixP([70, FLOOR - 2], [44, FLOOR - 4.5], ease(k)), s: 1, foot: mix(0, 35, ease(k)) },
        arm: { ua: r.ua, fa: r.fa },
        props: ({ hand }) => [floorLine, kb(hand, r.dir)],
      });
    },
  },
  kbCarry: {
    period: 1.4,
    cyclic: true,
    // A bell in one hand, walking tall without leaning towards it.
    frame: (k: number) => withProps(gait(k, { stride: 18, knee: 28, swing: 0, bend: 0 }), (f) => [floorLine, kb(hands(f)[0], 90, 4.6)]),
  },
  kbHalo: {
    period: 2.6,
    cyclic: true,
    frame: (k: number) => {
      // Upside down by the horns, the bell circles the head: past one ear, behind, past the other.
      const a = k * Math.PI * 2;
      const h: P = [75 + 11 * Math.sin(a), 30 + 6 * Math.cos(a)];
      return front({
        armR: { to: [h[0] + 1.5, h[1]], s: 1 },
        armL: { to: [h[0] - 1.5, h[1]], s: -1 },
        props: () => [floorLine, kb(h, -90, 4)],
      });
    },
  },
  kbWindmill: {
    period: 3.6,
    frame: (k: number) => {
      // Bell locked out overhead and kept straight up; hips push out and the free hand slides down to the foot.
      const e = ease(k);
      const tilt = mix(0, -58, e);
      const pelvis: P = [75 + 4 * e, 59];
      const f = front({ x: 4 * e, feet: 13, leg: 12 + 4 * e, legL: 12 - 4 * e });
      const rot = (p: P): P => {
        const c = Math.cos(rad(tilt)), s2 = Math.sin(rad(tilt));
        const dx = p[0] - pelvis[0], dy = p[1] - pelvis[1];
        return [pelvis[0] + dx * c - dy * s2, pelvis[1] + dx * s2 + dy * c];
      };
      const shL = rot([pelvis[0] - 8, 35]), shR = rot([pelvis[0] + 8, 35]);
      const neck = rot([pelvis[0], 31]);
      const head = rot([pelvis[0], 27]);
      const up = arm(shR, { ua: -90, fa: -90 });
      const legs = f.near.slice(0, 2);
      // The free hand slides down the inside of the front leg towards the foot.
      const shin = legs[1].c;
      const down = arm(shL, { to: mixP([shL[0], shL[1] + 25], [shin[0] + 3, shin[1] - 8], e), s: -1 });
      return {
        head,
        trunk: [[...shL, ...shR], [...neck, ...pelvis], f.trunk[2]],
        near: [...legs, up, down],
        far: [],
        props: [floorLine, kb(up.c, 95, 4)],
      };
    },
  },
  kbGetUp: {
    period: 9,
    frame: (k: number) => {
      // Lying with the bell punched up, then to the elbow, the hand, a kneel and standing. The bell arm stays straight up.
      // Angles run on past 180 so the body sits up the short way round.
      const poses: { hip: P; torso: number; foot: P; leg2: P; hand2: P }[] = [
        { hip: [84, 91], torso: 182, foot: [98, FLOOR - 2], leg2: [118, FLOOR - 2], hand2: [48, FLOOR - 1] },
        { hip: [84, 91], torso: 210, foot: [98, FLOOR - 2], leg2: [118, FLOOR - 2], hand2: [58, FLOOR - 1] },
        { hip: [84, 90], torso: 242, foot: [98, FLOOR - 2], leg2: [118, FLOOR - 2], hand2: [66, FLOOR - 1] },
        { hip: [86, 78], torso: 250, foot: [98, FLOOR - 2], leg2: [70, FLOOR - 2], hand2: [66, FLOOR - 1] },
        { hip: [84, 75], torso: 270, foot: [98, FLOOR - 2], leg2: [66, FLOOR - 2], hand2: [86, 82] },
        { hip: [96, 57], torso: 270, foot: [98, FLOOR - 2], leg2: [94, FLOOR - 2], hand2: [97, 82] },
      ];
      const n = poses.length - 1;
      const at = Math.min(n - 1e-9, k * n);
      const i = Math.floor(at), f = ease(at - i);
      const a = poses[i], b = poses[i + 1];
      const hip = mixP(a.hip, b.hip, f), torso = mix(a.torso, b.torso, f);
      const kneel = mix(i >= 3 ? 1 : 0, i + 1 >= 3 ? 1 : 0, f);
      return side({
        hip,
        torso,
        leg: { to: mixP(a.foot, b.foot, f), s: -1 },
        // The back knee comes down to the floor under the hip for the kneel.
        leg2: { to: mixP(a.leg2, b.leg2, f), s: -1, foot: mix(0, 40, kneel * (1 - (i >= 4 ? f : 0))) },
        arm: { ua: -90, fa: -90 },
        arm2: { to: mixP(a.hand2, b.hand2, f), s: 1 },
        props: ({ hand }) => [floorLine, kb(hand, 110, 4)],
      });
    },
  },
});

// Kettlebell exercises by name, before the general ones (a kettlebell clean is not a barbell clean).
const KB_BY_NAME: [RegExp, string][] = [
  [/turkish get-?up|get-?up.*kettlebell|kettlebell.*get-?up/i, "kbGetUp"],
  [/kettlebell.*halo|^halo\b/i, "kbHalo"],
  [/kettlebell.*windmill|windmill.*kettlebell/i, "kbWindmill"],
  [/kettlebell.*snatch|snatch.*kettlebell/i, "kbSnatch"],
  [/kettlebell.*(upright row|high pull)/i, "kbHighPull"],
  [/kettlebell.*clean.*(press|jerk)|kettlebell flow/i, "kbCleanPress"],
  [/kettlebell.*clean|clean.*kettlebell/i, "kbClean"],
  [/kettlebell.*thruster/i, "kbThruster"],
  [/kettlebell.*(push press|jerk)/i, "kbPushPress"],
  [/kettlebell.*front squat|front squats? with (two )?kettlebells/i, "kbFrontSquat"],
  [/kettlebell.*floor press/i, "kbFloorPress"],
  [/kettlebell.*(overhead|military|shoulder|strict|bottoms-up)? ?press$|kettlebell.*(overhead|military|shoulder|bottoms-up) press/i, "kbPress"],
  [/kettlebell.*swing|swing.*kettlebell/i, "kbSwing"],
  [/kettlebell.*goblet|goblet.*kettlebell/i, "kbGoblet"],
  [/kettlebell.*(deadlift|rdl)/i, "kbDeadlift"],
  [/kettlebell.*row/i, "kbRow"],
  [/kettlebell.*(lunge|split squat)/i, "kbLunge"],
  [/suitcase carry|kettlebell.*carry|single-arm farmer/i, "kbCarry"],
];

// ── Core on the floor: dead bug, side plank, cobra ──

Object.assign(PATTERNS, {
  deadBug: {
    period: 3,
    frame: (k: number) => {
      // On the back, arms up and knees over hips; one arm reaches back overhead as the other leg straightens out low.
      const e = ease(k);
      return side({
        hip: [82, FLOOR - 3],
        torso: 180,
        arm: { ua: mix(-90, -168, e), fa: mix(-90, -172, e) },
        arm2: { ua: -90, fa: -90 },
        leg: { th: -90, sh: 0, foot: -80 },
        leg2: { th: mix(-90, -14, e), sh: mix(0, -10, e), foot: mix(-80, -60, e) },
        props: () => [floorLine],
      });
    },
  },
  sidePlank: {
    period: 3.6,
    frame: (k: number) => {
      // Seen from the front, lying on one side: elbow under the shoulder, feet stacked. The hips sag a little,
      // lift into a straight line, and the top arm reaches up.
      const e = ease(k);
      const sh: P = [92, FLOOR - 1.5 - UA];
      const ankle: P = [mix(34, 33, e), FLOOR - 4];
      const hip = reach(ankle, sh, TH + SH, T, 1);
      const f = side({
        hip,
        torso: ang(hip, sh),
        leg: { to: ankle, s: -1, foot: -20 },
        arm: { ua: mix(172, 270, e), fa: mix(176, 270, e) },
        props: () => [floorLine],
      });
      const elbow: P = [sh[0], FLOOR - 1.5];
      return { ...f, far: [{ a: sh, b: elbow, c: [elbow[0] + FA, FLOOR - 1.5] }] };
    },
  },
  cobra: {
    period: 4.4,
    frame: (k: number) => {
      // Face down, hands under the shoulders: press the chest up with the hips left on the floor, then lower.
      const e = ease(k);
      const torso = mix(-4, -56, e);
      return side({
        hip: [70, FLOOR - 3],
        torso,
        tilt: mix(0, -14, e),
        arm: { to: [84, FLOOR - 1], s: 1 },
        leg: { th: 180, sh: 180, foot: 180 },
        props: () => [floorLine],
      });
    },
  },
});

// ── More gym moves, so each kind of exercise has its own animation rather than a near one ──

/** A frame partway between key poses, for moves with more than two positions (a burpee, a box jump). */
type Key = { at: number; hip: P; torso: number; foot: P; hand: P; footAngle?: number };
function through(keys: Key[], k: number, props: Prop[] = [floorLine]): Frame {
  let i = 0;
  while (i < keys.length - 2 && k > keys[i + 1].at) i++;
  const a = keys[i], b = keys[i + 1];
  const e = ease(Math.max(0, Math.min(1, (k - a.at) / (b.at - a.at))));
  return side({
    hip: mixP(a.hip, b.hip, e),
    torso: mix(a.torso, b.torso, e),
    leg: { to: mixP(a.foot, b.foot, e), s: -1, foot: mix(a.footAngle ?? 0, b.footAngle ?? 0, e) },
    arm: { to: mixP(a.hand, b.hand, e), s: 1 },
    props: () => props,
  });
}
const benchProps: Prop[] = [{ t: "line", pts: [38, 66, 88, 66], w: 4 }, { t: "line", pts: [44, 66, 44, FLOOR] }, { t: "line", pts: [82, 66, 82, FLOOR] }];

Object.assign(PATTERNS, {
  skullCrusher: {
    period: 3.2,
    frame: (k: number) => {
      // On the bench, upper arms still and pointing up; only the elbows bend, the bar coming down to the forehead.
      const e = ease(k);
      return side({
        hip: [76, 62],
        torso: 180,
        leg: { to: [96, FLOOR - 2], s: -1 },
        arm: { ua: -104, fa: mix(-100, 168, e) },
        props: ({ hand }) => [floorLine, ...benchProps, bar(hand, 6)],
      });
    },
  },
  kickback: {
    period: 2.8,
    frame: (k: number) => {
      // Bent over, the upper arm held back along the body; the forearm swings from hanging down to straight back.
      const e = ease(k);
      return side({
        hip: [62, 60],
        torso: -20,
        leg: { to: [70, FLOOR - 2], s: -1 },
        arm: { ua: 168, fa: mix(92, 172, e) },
        props: ({ hand }) => [floorLine, bell(hand)],
      });
    },
  },
  uprightRow: {
    period: 3,
    frame: (k: number) => {
      // Standing, the bar pulled straight up the front of the body to the chin, elbows leading up and out.
      const s = stand();
      const sh = go(s.hip, -90, T);
      const e = ease(k);
      return side({ ...s, torso: -90, arm: { to: mixP([sh[0] + 3, sh[1] + 24], [sh[0] + 6, sh[1] - 1], e), s: -1 }, props: ({ hand }) => [floorLine, bar(hand, 6)] });
    },
  },
  pullover: {
    period: 3.4,
    frame: (k: number) => {
      // Lying on the bench, arms straight: the weight goes from over the chest back past the head, then returns.
      const e = ease(k);
      const a = mix(-84, -168, e);
      return side({ hip: [76, 62], torso: 180, leg: { to: [96, FLOOR - 2], s: -1 }, arm: { ua: a, fa: a + 4 }, props: ({ hand }) => [floorLine, ...benchProps, bell(hand, 4.2)] });
    },
  },
  straightArm: {
    period: 3,
    frame: (k: number) => {
      // Leaning a little into the cable, arms straight: from out in front down to the thighs.
      const e = ease(k);
      const a = mix(-36, 80, e);
      return side({
        ...stand(66),
        torso: -78,
        arm: { ua: a, fa: a },
        props: ({ hand }) => [floorLine, { t: "line", pts: [hand[0], hand[1], 104, 8] }, { t: "line", pts: [108, 4, 108, FLOOR], w: 3 }],
      });
    },
  },
  hangingLegRaise: {
    period: 3.2,
    frame: (k: number) => {
      // Hanging still from the bar, legs straight, lifted to level and lowered with control.
      const e = ease(k);
      const handP: P = [76, 9];
      const sh = go(handP, 90, UA + FA - 0.2);
      const hip = go(sh, 90, T);
      const th = mix(94, 4, e);
      return side({ hip, torso: -90, leg: { th, sh: th - 4, foot: th - 26 }, arm: { to: handP, s: -1 }, props: () => [{ t: "line", pts: [40, 9, 112, 9], w: 2.5 }] });
    },
  },
  lyingLegCurl: {
    period: 3,
    frame: (k: number) => {
      // Face down on the bench, the heels curled up towards the seat.
      const e = ease(k);
      const sh = mix(2, -108, e);
      return side({
        hip: [80, 62],
        torso: 180,
        leg: { th: 2, sh, foot: sh + 90 },
        arm: { ua: 100, fa: 90 },
        props: ({ hip }) => [floorLine, { t: "line", pts: [46, hip[1] + 4.5, 116, hip[1] + 4.5], w: 4 }, { t: "line", pts: [56, hip[1] + 4.5, 56, FLOOR] }, { t: "line", pts: [108, hip[1] + 4.5, 108, FLOOR] }],
      });
    },
  },
  nordicCurl: {
    period: 3.6,
    frame: (k: number) => {
      // Kneeling tall with the heels held, the body leans forward in one straight line from the knees.
      const e = ease(k);
      const knee: P = [74, FLOOR - 3];
      const lean = mix(-90, -34, e);
      const hip = go(knee, lean, TH);
      const sh = go(hip, lean, T);
      return side({
        hip,
        torso: lean,
        leg: { th: lean + 180, sh: 180, foot: 100 },
        arm: { to: go(sh, lean + 150, 9), s: 1 },
        props: () => [floorLine, { t: "line", pts: [50, FLOOR - 7, 58, FLOOR - 7], w: 3 }],
      });
    },
  },
  burpee: {
    period: 3,
    cyclic: true,
    frame: (k: number) => {
      // Down to a squat, hands on the floor, feet back to a plank, feet in again, and a jump with the arms up.
      const plankHip = go([36, FLOOR - 4], -13, TH + SH);
      const plankSh = go(plankHip, -13, T);
      return through(
        [
          { at: 0, hip: [75, 57], torso: -90, foot: [76, FLOOR - 2], hand: [77, 57] },
          { at: 0.18, hip: [66, 74], torso: -40, foot: [76, FLOOR - 2], hand: [88, FLOOR - 1] },
          { at: 0.32, hip: plankHip, torso: -13, foot: [36, FLOOR - 4], hand: [plankSh[0] + 2, FLOOR - 1], footAngle: 70 },
          { at: 0.46, hip: plankHip, torso: -13, foot: [36, FLOOR - 4], hand: [plankSh[0] + 2, FLOOR - 1], footAngle: 70 },
          { at: 0.6, hip: [66, 74], torso: -40, foot: [76, FLOOR - 2], hand: [88, FLOOR - 1] },
          { at: 0.78, hip: [75, 51], torso: -90, foot: [75, FLOOR - 8], hand: [78, -4], footAngle: 55 },
          { at: 1, hip: [75, 57], torso: -90, foot: [76, FLOOR - 2], hand: [77, 57] },
        ],
        k,
      );
    },
  },
  boxJump: {
    period: 3.2,
    cyclic: true,
    frame: (k: number) => {
      // Dip and swing the arms, jump up onto the box, land soft, stand tall, and step back down.
      const top = FLOOR - 22;
      return through(
        [
          { at: 0, hip: [56, 57], torso: -90, foot: [56, FLOOR - 2], hand: [57, 57] },
          { at: 0.18, hip: [50, 70], torso: -48, foot: [58, FLOOR - 2], hand: [40, 68] },
          { at: 0.36, hip: [78, 42], torso: -80, foot: [84, 70], hand: [108, 0], footAngle: 40 },
          { at: 0.5, hip: [90, top - 22], torso: -50, foot: [98, top - 2], hand: [110, top - 26] },
          { at: 0.66, hip: [98, top - 38], torso: -90, foot: [98, top - 2], hand: [99, top - 38] },
          { at: 0.84, hip: [74, 50], torso: -88, foot: [72, 84], hand: [75, 50], footAngle: 20 },
          { at: 1, hip: [56, 57], torso: -90, foot: [56, FLOOR - 2], hand: [57, 57] },
        ],
        k,
        [floorLine, { t: "box", c: [99, FLOOR - 11], w: 30, h: 22 }],
      );
    },
  },
  jumpSquat: {
    period: 1.8,
    frame: (k: number) => {
      // From a deep squat, arms forward, straight up into the air, arms swinging down.
      const e = ease(k);
      return side({
        hip: mixP([64, 72], [75, 47], e),
        torso: mix(-42, -88, e),
        leg: { to: mixP([76, FLOOR - 2], [75, FLOOR - 12], e), s: -1, foot: mix(0, 55, e) },
        arm: { to: mixP([96, 52], [74, 49], e), s: 1 },
        props: () => [floorLine],
      });
    },
  },
  goodMorning: {
    period: 3.4,
    frame: (k: number) => {
      // The bar on the back, legs nearly straight: bow forward from the hips until the back is level.
      const e = ease(k);
      return barOnBack(mixP([74, 57], [64, 59], e), mix(-90, -6, e), 76);
    },
  },
  singleLegRdl: {
    period: 3.6,
    frame: (k: number) => {
      // On one leg: the body tips forward as the other leg lifts behind in one line, the weight hanging down.
      const e = ease(k);
      const torso = mix(-88, -6, e);
      const back = mix(94, 178, e);
      return side({
        hip: [72, 57],
        torso,
        leg: { to: [73, FLOOR - 2], s: -1 },
        leg2: { th: back, sh: back, foot: back - 90 },
        arm: { ua: 90, fa: 90 },
        props: ({ hand }) => [floorLine, bell(hand)],
      });
    },
  },
  stepUp: {
    period: 3.2,
    frame: (k: number) => {
      // One foot on the box: push through it to stand on top, the other knee driving up, then step back down.
      const e = ease(k);
      const top = FLOOR - 20;
      return side({
        hip: mixP([70, 58], [88, top - 37], e),
        torso: mix(-80, -90, e),
        leg: { to: [92, top - 2], s: -1 },
        leg2: { to: mixP([60, FLOOR - 2], [96, top - 20], e), s: -1, foot: mix(0, 60, e) },
        arm: { ua: 92, fa: 88 },
        props: () => [floorLine, { t: "box", c: [94, FLOOR - 10], w: 28, h: 20 }],
      });
    },
  },
  wallSit: {
    period: 4,
    frame: (k: number) => {
      // Back flat on the wall, thighs level: held still, breathing.
      const y = mix(75, 74, ease(k));
      return side({
        hip: [62, y],
        torso: -90,
        leg: { to: [82, FLOOR - 2], s: -1 },
        arm: { ua: 80, fa: 84 },
        props: () => [floorLine, { t: "line", pts: [55, 14, 55, FLOOR], w: 3 }],
      });
    },
  },
  gluteKickback: {
    period: 2.6,
    frame: (k: number) => {
      // On hands and knees, back flat: one leg kicks back and up, the knee bent, then comes back under.
      const e = ease(k);
      const hip: P = [60, 74];
      const th = mix(90, 196, e);
      return side({
        hip,
        torso: 0,
        tilt: 0,
        leg: { th, sh: mix(180, 250, e), foot: mix(90, 160, e) },
        leg2: { th: 90, sh: 180, foot: 90 },
        arm: { to: [84, FLOOR - 1], s: 1 },
        props: () => [floorLine],
      });
    },
  },
  pallof: {
    period: 3,
    frame: (k: number) => {
      // Standing side-on to the cable, hands at the chest press straight out and hold, the body not turning.
      const s = stand(72);
      const sh = go(s.hip, -90, T);
      const e = ease(k);
      return side({
        ...s,
        torso: -90,
        arm: { to: mixP([sh[0] + 8, sh[1] + 8], [sh[0] + 24, sh[1] + 6], e), s: 1 },
        props: ({ hand }) => [floorLine, { t: "line", pts: [hand[0], hand[1], 24, 41] }, { t: "line", pts: [20, 30, 20, FLOOR], w: 3 }],
      });
    },
  },
  foamRoll: {
    period: 3.6,
    frame: (k: number) => {
      // The upper back on a roller, feet on the floor and hips up: the body rolls up and down over it.
      const e = ease(k);
      const roll: P = [mix(50, 60, e), FLOOR - 6];
      const sh: P = [roll[0] - mix(4, -4, e), FLOOR - 12];
      const hip = go(sh, -6, T);
      const torso = ang(hip, sh);
      return side({ hip, torso, tilt: 20, leg: { to: [100, FLOOR - 2], s: -1 }, arm: { to: go(sh, torso + 64, 10), s: 1 }, props: () => [floorLine, { t: "ring", c: roll, r: 6 }] });
    },
  },
});

/** Turns the upper body of a front view about the middle of the hips, by deg (positive leans to the figure's left). */
function leanFront(f: Frame, deg: number): Frame {
  const [, , hips] = f.trunk;
  const c: P = [(hips[0] + hips[2]) / 2, (hips[1] + hips[3]) / 2];
  const r = rad(-deg), cos = Math.cos(r), sin = Math.sin(r);
  const turn = (p: P): P => [c[0] + (p[0] - c[0]) * cos - (p[1] - c[1]) * sin, c[1] + (p[0] - c[0]) * sin + (p[1] - c[1]) * cos];
  const seg = (s: number[]) => [...turn([s[0], s[1]]), ...turn([s[2], s[3]])];
  const limb = (l: Limb): Limb => ({ a: turn(l.a), b: turn(l.b), c: turn(l.c) });
  const [legR, legL, armR, armL] = f.near;
  return { ...f, head: turn(f.head), trunk: [seg(f.trunk[0]), seg(f.trunk[1]), hips], near: [legR, legL, limb(armR), limb(armL)] };
}

Object.assign(PATTERNS, {
  sideBend: {
    period: 3.2,
    frame: (k: number) => {
      // Seen from the front, a weight in one hand: bend sideways towards it and come back up, hips still.
      const e = ease(k);
      const f = front({ feet: 10, props: () => [] });
      const bent = leanFront(f, mix(4, -24, e));
      return { ...bent, props: [floorLine, bell(bent.near[2].c, 4)] };
    },
  },
  standingLegCurl: {
    period: 2.8,
    frame: (k: number) => {
      // Standing tall, hands on a support: one heel curls up behind towards the seat.
      const e = ease(k);
      const s = stand(72);
      const sh = mix(90, 198, e);
      return side({
        ...s,
        torso: -88,
        leg2: { th: mix(90, 104, e), sh, foot: sh - 90 },
        arm: { to: [96, 52], s: 1 },
        props: () => [floorLine, { t: "line", pts: [94, 52, 104, 52], w: 3 }, { t: "line", pts: [104, 52, 104, FLOOR], w: 2 }],
      });
    },
  },
  abRollout: {
    period: 3.4,
    frame: (k: number) => {
      // On the knees, arms straight down to the wheel: roll it out until the body is long and low, then pull it back in.
      const e = ease(k);
      const knee: P = [52, FLOOR - 3];
      const wheel: P = [mix(78, 110, e), FLOOR - 5];
      const lean = mix(-60, -12, e);
      const hip = go(knee, lean, TH);
      const sh = reach(hip, wheel, T, UA + FA - 0.5, -1);
      const a = ang(sh, wheel);
      return side({
        hip,
        torso: ang(hip, sh),
        tilt: mix(20, -4, e),
        leg: { th: lean + 180, sh: 180, foot: 100 },
        arm: { ua: a, fa: a },
        props: () => [floorLine, { t: "ring", c: wheel, r: 5 }],
      });
    },
  },
});

const BY_NAME: [RegExp, string][] = [
  // Moves that share a muscle group or a pictogram with others but move their own way.
  [/^walking,/i, "walk"],
  [/overhead press|press behind (the )?neck/i, "ohp"],
  [/front raise/i, "frontRaise"],
  [/pulldown behind/i, "pulldown"],
  [/(decline|incline).*crunch/i, "crunch"],
  [/close.grip ez.bar press/i, "bench"],
  [/glute drive/i, "bridge"],
  [/pull.through/i, "deadlift"],
  [/monster walk/i, "hipAbduct"],
  [/hip extension with band/i, "gluteKickback"],
  [/^leg lift$/i, "legRaise"],
  [/^overhead squat/i, "squat"],
  [/^wall ball/i, "throwBall"],
  [/landmine (rotation|180)/i, "woodchop"],
  [/plyo.*push.?up/i, "pushup"],
  [/around the worlds|cross over - with bands/i, "fly"],
  [/burpee|man.?maker|sprawl/i, "burpee"],
  [/box jump|jump(ing)? onto|depth jump/i, "boxJump"],
  [/jump squat|squat jump|tuck jump|broad jump|frog jump|pop squat/i, "jumpSquat"],
  [/skull ?crusher|lying (triceps|tricep) extension|french press|jm press|lying.*triceps/i, "skullCrusher"],
  [/glute kickback|donkey kick|quadruped (hip extension|kickback)|bird.?dog|fire hydrant/i, "gluteKickback"],
  [/kickback/i, "kickback"],
  [/upright .*row|(barbell|dumbbell|cable|band).*high pull|row to neck/i, "uprightRow"],
  [/pullover/i, "pullover"],
  [/straight.arm (pulldown|pushdown|pull.?down)|stiff.arm pull/i, "straightArm"],
  [/hanging (leg|knee) raise|captain'?s chair|toes.to.bar|knees.to.(elbow|chest).*hang|hanging.*tuck/i, "hangingLegRaise"],
  [/lying (leg|hamstring) curl|prone (leg|hamstring) curl/i, "lyingLegCurl"],
  [/^(?!.*reverse).*nordic (hamstring )?curl|glute.ham raise/i, "nordicCurl"],
  [/^(?!.*staggered).*(single|one).leg(ged)?\b.*(deadlift|rdl)/i, "singleLegRdl"],
  [/good ?morning/i, "goodMorning"],
  [/^(?!.*jump).*(step.?up|step.?down|box step)/i, "stepUp"],
  [/wall sit|wall squat/i, "wallSit"],
  [/pallof/i, "pallof"],
  [/foam roll|\bsmr\b|self.myofascial/i, "foamRoll"],
  [/(lying|floor|flat bench) leg raise|leg raise \(lying\)|flutter kick|scissor kick|reverse crunch/i, "legRaise"],
  [/behind.the.neck press|press.*behind.the.neck/i, "ohp"],
  [/devil press/i, "burpee"],
  [/rope climb/i, "climb"],
  [/side bend|side bends/i, "sideBend"],
  [/standing .*leg curl|standing leg curl/i, "standingLegCurl"],
  [/lying .*leg curl|ball leg curl|slid(er|ing).*leg curl|towel.*leg curl|trx hamstring curl/i, "lyingLegCurl"],
  [/ab (wheel )?roll ?out|ab roller|barbell (ab )?rollout|stability ball rollout|wheel rollout|body saw|fallout/i, "abRollout"],
  [/reverse (pec deck|machine fly|fly)|back fly|rear delt/i, "facePull"],
  [/(lying|decline|incline|flat).*tricep/i, "skullCrusher"],
  [/bent.over.*tricep/i, "kickback"],
  [/(bar|barbell|ez|dumbbell|biceps?|concentration|hammer|preacher|spider|drag) curl/i, "curl"],
  [/side leg raise|side.lying (leg|hip) (raise|abduction)|clamshell|lying (band )?hip abduction/i, "hipAbduct"],
  [/rear leg raise/i, "gluteKickback"],
  [/soleus raise|calf raise|calf press/i, "calf"],
  [/oblique crunch|cross.body crunch|kneeling cable crunch|rope crunch|cable crunch/i, "crunch"],
  [/jumping lunge|split jump|crossover reverse lunge/i, "lunge"],
  [/plyo(metric)? push.?up|clap push/i, "pushup"],
  [/plank jack/i, "plank"],
  [/bench jump|rocket jump|frog hop|scissors? jump|pogo|bound|hurdle hop/i, "jumpSquat"],
  [/skater jump/i, "skate"],
  [/squeeze press|decline smith press/i, "bench"],
  [/lying machine squat/i, "legPress"],
  [/straight.arm front delt raise|car drivers/i, "frontRaise"],
  [/half.kneeling cable face pull/i, "facePull"],
  [/prone cobra/i, "cobra"],
  [/incline.*curl/i, "curl"],
  [/front leg raise/i, "kick"],
  [/russian twist|seated (russian )?twist|v-sit twist|seated oblique twist/i, "seatedTwist"],
  [/dead ?bug/i, "deadBug"],
  [/side plank|side bridge/i, "sidePlank"],
  [/cobra (stretch|pose)|upward.facing dog|up.?dog/i, "cobra"],
];

/** The move for an exercise's icon key: its own, a close one, or walking/squatting if nothing fits. */
export function moveFor(key: string, kind: "strength" | "cardio" = "strength", name = "", equipment = ""): string {
  // A kettlebell exercise whose name doesn't say so ("Alternating hang clean") still gets the kettlebell move.
  const kbName = equipment === "Kettlebell" && !/kettlebell/i.test(name) ? `Kettlebell ${name}` : name;
  if (!/dumbbell|barbell/i.test(name)) for (const [re, move] of KB_BY_NAME) if (re.test(kbName)) return move;
  for (const [re, move] of BY_NAME) if (re.test(name)) return move;
  if (key in PATTERNS) return key;
  const alias = ALIAS[key];
  if (alias && alias in PATTERNS) return alias;
  return kind === "cardio" ? "walk" : "squat";
}

const fits = new Map<Pattern, [number, number, number, number]>();

/**
 * The part of the picture a move uses, as an SVG viewBox: the figure and what it holds through the
 * whole loop, with a margin, widened to the picture's 3:2 shape. Small moves done lying down get
 * zoomed in; nothing is ever cut off.
 */
export function fitBox(p: Pattern): [number, number, number, number] {
  const hit = fits.get(p);
  if (hit) return hit;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (q: P, r = 0) => {
    x0 = Math.min(x0, q[0] - r); y0 = Math.min(y0, q[1] - r);
    x1 = Math.max(x1, q[0] + r); y1 = Math.max(y1, q[1] + r);
  };
  for (let i = 0; i <= 40; i++) {
    const f = p.frame(i / 40);
    add(f.head, 5);
    for (const l of [...f.near, ...f.far]) for (const q of [l.a, l.b, l.c, ...(l.d ? [l.d] : [])]) add(q, 3);
    for (const t of f.trunk) for (let j = 0; j < t.length; j += 2) add([t[j], t[j + 1]], 4);
    for (const pr of f.props) {
      if (pr.t === "plate" || pr.t === "bell" || pr.t === "ring") add(pr.c, pr.r + 1);
      if (pr.t === "kb") add(kbBall(pr), pr.r + 1);
      else if (pr.t === "box") add(pr.c, Math.max(pr.w, pr.h) / 2);
      // Short lines are equipment; long ones (the floor, water) are scenery that may run off the edges.
      else if (pr.t === "line") {
        const xs = pr.pts.filter((_, j) => j % 2 === 0);
        if (Math.max(...xs) - Math.min(...xs) < 100) for (let j = 0; j < pr.pts.length; j += 2) add([pr.pts[j], pr.pts[j + 1]], 2);
      }
    }
  }
  // The floor stays in view, just below the feet.
  if (y1 >= FLOOR - 6) y1 = Math.max(y1, FLOOR + 3);
  const pad = 7;
  let w = Math.max(x1 - x0 + pad * 2, 84), h = Math.max(y1 - y0 + pad * 2, 56);
  if (w / h > 1.5) h = w / 1.5;
  else w = h * 1.5;
  const box: [number, number, number, number] = [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h];
  fits.set(p, box);
  return box;
}

/** How far through the move, 0 to 1 and back, t seconds into the loop. */
export const tempo = (t: number, period: number) => (1 - Math.cos((2 * Math.PI * t) / period)) / 2;

export const hasMove = (key: string) => key in PATTERNS || key in ALIAS;

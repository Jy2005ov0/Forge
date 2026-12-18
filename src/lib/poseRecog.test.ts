import { describe, expect, it } from "vitest";
import { P, features, newCoach, step, voteMove, type Frame, type Landmark, type MoveId } from "./poseRecog";

// Simulated people doing exercises: landmarks built from joint angles, 30 frames a second.

const blank = (): Frame => Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.99 }));
const put = (f: Frame, i: number, p: Landmark) => (f[i] = { ...p, visibility: 0.99 });
const add = (p: Landmark, len: number, deg: number): Landmark => ({ x: p.x + len * Math.sin((deg * Math.PI) / 180), y: p.y - len * Math.cos((deg * Math.PI) / 180) });

/** Side view: knee flexion 0 (standing) to ~100 (deep squat); lean is the torso's lean forward. */
function sideLegs(flex: number, lean: number, opts: { kneeGap?: number; arms?: (sh: Landmark) => [Landmark, Landmark] } = {}): Frame {
  const f = blank();
  for (const [side, extra] of [["l", 0], ["r", opts.kneeGap ?? 0]] as const) {
    const fx = flex + extra;
    const ank = { x: 0.5 + (side === "r" ? 0.01 : 0), y: 0.9 };
    const knee = add(ank, 0.2, fx / 2);
    const hip = add(knee, 0.2, -fx / 2);
    put(f, side === "l" ? P.lAnk : P.rAnk, ank);
    put(f, side === "l" ? P.lKnee : P.rKnee, knee);
    put(f, side === "l" ? P.lHip : P.rHip, hip);
  }
  const hip = f[P.lHip];
  const sh = add(hip, 0.3, lean);
  put(f, P.lSh, sh);
  put(f, P.rSh, { x: sh.x + 0.05, y: sh.y });
  const [el, wr] = opts.arms ? opts.arms(sh) : [add(sh, 0.14, 175), add(add(sh, 0.14, 175), 0.13, 175)];
  for (const [e, w, dx] of [[P.lEl, P.lWr, 0], [P.rEl, P.rWr, 0.05]] as const) {
    put(f, e, { x: el.x + dx, y: el.y });
    put(f, w, { x: wr.x + dx, y: wr.y });
  }
  put(f, P.nose, add(sh, 0.08, lean));
  return f;
}

/** Push-up / plank, side view: shoulder height above the floor, hips dropped by `sag`. */
function prone(shoulderH: number, sag = 0): Frame {
  const f = blank();
  const floor = 0.85;
  const ank = { x: 0.85, y: floor };
  const sh = { x: 0.35, y: floor - shoulderH };
  const hip = { x: (ank.x + sh.x) / 2, y: (ank.y + sh.y) / 2 + sag };
  const arm = 0.12;
  const wr = { x: sh.x, y: floor };
  // Elbow out to the side of the shoulder–wrist line, at the right bend.
  const half = Math.min(shoulderH / 2, arm);
  const out = Math.sqrt(Math.max(0, arm * arm - half * half));
  const el = { x: sh.x + out, y: sh.y + half };
  for (const [a, b] of [[P.lAnk, P.rAnk], [P.lKnee, P.rKnee], [P.lHip, P.rHip], [P.lSh, P.rSh], [P.lEl, P.rEl], [P.lWr, P.rWr]] as const) {
    const p = a === P.lAnk ? ank : a === P.lKnee ? { x: (ank.x + hip.x) / 2, y: (ank.y + hip.y) / 2 } : a === P.lHip ? hip : a === P.lSh ? sh : a === P.lEl ? el : wr;
    put(f, a, p);
    put(f, b, { x: p.x, y: p.y + 0.001 });
  }
  return f;
}

/** Front view: arms out to the side by `raise` degrees, elbows bent, feet apart by `feet`. */
function front(opts: { raise?: number; elbow?: number; feet?: number; wristOverhead?: number }): Frame {
  const f = blank();
  const lSh = { x: 0.45, y: 0.35 };
  const rSh = { x: 0.55, y: 0.35 };
  put(f, P.lSh, lSh);
  put(f, P.rSh, rSh);
  put(f, P.lHip, { x: 0.46, y: 0.6 });
  put(f, P.rHip, { x: 0.54, y: 0.6 });
  const feet = opts.feet ?? 0.1;
  put(f, P.lKnee, { x: 0.5 - feet / 2, y: 0.75 });
  put(f, P.rKnee, { x: 0.5 + feet / 2, y: 0.75 });
  put(f, P.lAnk, { x: 0.5 - feet / 2, y: 0.9 });
  put(f, P.rAnk, { x: 0.5 + feet / 2, y: 0.9 });
  const raise = opts.raise ?? 0;
  const lEl = add(lSh, 0.13, 180 + raise);
  const rEl = add(rSh, 0.13, 180 - raise);
  put(f, P.lEl, lEl);
  put(f, P.rEl, rEl);
  const bend = opts.elbow ?? 180;
  put(f, P.lWr, add(lEl, 0.12, 180 + raise + (180 - bend)));
  put(f, P.rWr, add(rEl, 0.12, 180 - raise - (180 - bend)));
  put(f, P.nose, { x: 0.5, y: 0.25 });
  return f;
}

/** Run a move: `pose(p)` for p going 0 → 1 → 0 each rep. */
function run(pose: (p: number) => Frame, reps: number, opts: { lock?: MoveId; perRep?: number; restFrames?: number; ms?: number } = {}) {
  let s = newCoach(opts.lock ?? null);
  let t = 0;
  const per = opts.perRep ?? 50;
  const push = (f: Frame) => {
    s = step(s, features(f), (t += opts.ms ?? 33));
  };
  for (let i = 0; i < (opts.restFrames ?? 10); i++) push(pose(0));
  for (let r = 0; r < reps; r++) for (let i = 0; i < per; i++) push(pose(Math.sin((i / per) * Math.PI)));
  for (let i = 0; i < 10; i++) push(pose(0));
  return s;
}

describe("camera coach", () => {
  it("recognises squats and counts them, with a depth tip for shallow ones", () => {
    const deep = run((p) => sideLegs(p * 100, p * 35), 6);
    expect(deep.move).toBe("squat");
    expect(deep.reps).toBe(6);
    expect(Object.keys(deep.tips)).toEqual([]);
    const shallow = run((p) => sideLegs(p * 60, p * 20), 5);
    expect(shallow.move).toBe("squat");
    expect(shallow.reps).toBe(5);
    expect(shallow.tips["Go a little deeper: hips down to knee height."]).toBeGreaterThan(0);
  });
  it("tells a lunge (one knee far more bent) from a squat", () => {
    const s = run((p) => sideLegs(p * 60, 5, { kneeGap: p * 50 }), 5);
    expect(s.move).toBe("lunge");
    expect(s.reps).toBe(5);
  });
  it("counts push-ups and notices sagging hips", () => {
    const good = run((p) => prone(0.23 - p * 0.12), 5);
    expect(good.move).toBe("pushup");
    expect(good.reps).toBe(5);
    expect(Object.keys(good.tips)).toEqual([]);
    const sag = run((p) => prone(0.23 - p * 0.12, 0.08), 5);
    expect(sag.move).toBe("pushup");
    expect(sag.tips["Keep your hips in line with your shoulders."]).toBeGreaterThan(0);
  });
  it("times a plank hold", () => {
    let s = newCoach();
    for (let i = 0; i < 300; i++) s = step(s, features(prone(0.2)), i * 33);
    expect(s.move).toBe("plank");
    expect(s.held).toBeGreaterThan(8);
    expect(s.held).toBeLessThan(10.5);
  });
  it("counts curls and shoulder presses, and tells them apart", () => {
    const curl = run((p) => front({ elbow: 170 - p * 130 }), 8);
    expect(curl.move).toBe("curl");
    expect(curl.reps).toBe(8);
    const press = run((p) => front({ raise: 85 + p * 80, elbow: 90 + p * 85 }), 6);
    expect(press.move).toBe("press");
    expect(press.reps).toBe(6);
  });
  it("counts jumping jacks", () => {
    const s = run((p) => front({ raise: p * 170, feet: 0.1 + p * 0.25 }), 10, { perRep: 24 });
    expect(s.move).toBe("jack");
    expect(s.reps).toBe(10);
  });
  it("counts the chosen exercise when it's picked by hand", () => {
    const s = run((p) => sideLegs(p * 100, p * 35), 3, { lock: "squat" });
    expect(s.locked).toBe(true);
    expect(s.reps).toBe(3);
  });
  it("ignores frames where the body is out of view", () => {
    let s = newCoach("squat");
    const f = sideLegs(90, 30);
    f[P.lSh] = { ...f[P.lSh], visibility: 0.1 };
    s = step(s, features(f), 33);
    expect(features(f)).toBeNull();
    expect(s.reps).toBe(0);
  });
  it("still counts when the phone only manages 15 frames a second", () => {
    // The app detects at most ~15 times a second so the screen stays responsive.
    const sq = run((p) => sideLegs(p * 100, p * 35), 6, { perRep: 25, ms: 66 });
    expect(sq.move).toBe("squat");
    expect(sq.reps).toBe(6);
    const jacks = run((p) => front({ raise: p * 170, feet: 0.1 + p * 0.25 }), 10, { perRep: 12, ms: 66 });
    expect(jacks.move).toBe("jack");
    expect(jacks.reps).toBe(10);
    const push = run((p) => prone(0.23 - p * 0.12), 5, { perRep: 25, ms: 66 });
    expect(push.move).toBe("pushup");
    expect(push.reps).toBe(5);
  });
});

describe("recognising a whole clip", () => {
  // A clip at 6 frames a second (as a video is checked), `reps` reps of `secs` seconds each.
  const clip = (pose: (p: number) => Frame, reps: number, secs = 2, fps = 6) => {
    const out = [];
    for (let i = 0; i < fps; i++) out.push(features(pose(0)));
    for (let r = 0; r < reps; r++) for (let i = 0; i < secs * fps; i++) out.push(features(pose(Math.sin((i / (secs * fps)) * Math.PI))));
    return out;
  };
  it("names the exercise most of the clip shows", () => {
    expect(voteMove(clip((p) => sideLegs(p * 100, p * 35), 6), 6)).toBe("squat");
    expect(voteMove(clip((p) => prone(0.23 - p * 0.12), 6), 6)).toBe("pushup");
    expect(voteMove(clip((p) => sideLegs(p * 60, 5, { kneeGap: p * 50 }), 6), 6)).toBe("lunge");
  });
  it("gives no answer for a clip that's too short, has no one in it, or shows no clear move", () => {
    expect(voteMove(clip((p) => sideLegs(p * 100, p * 35), 1), 6)).toBeNull();
    expect(voteMove(Array(120).fill(null), 6)).toBeNull();
    expect(voteMove(clip(() => sideLegs(0, 0), 6), 6)).toBeNull();
  });
  it("ignores a few seconds of something else in the clip", () => {
    const frames = [...clip(() => sideLegs(0, 0), 2), ...clip((p) => sideLegs(p * 100, p * 35), 6)];
    expect(voteMove(frames, 6)).toBe("squat");
  });
});

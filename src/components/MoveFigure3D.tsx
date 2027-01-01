import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Pause, Play, Rotate3d } from "lucide-react";
import * as THREE from "three";
import { PATTERNS, fitBox, tempo } from "../lib/moveFigure";
import { lift, type Kit, type Pose3, type Side, type V } from "../lib/move3d";
import { t } from "../i18n";

// The exercise figure in 3D: a lit figure on a floor with its shadow, turning slowly from side to
// side so you see the move from more than one angle. Drag to turn it yourself; tap to pause.

const KIT = 0xa9b3c7;
/** The figure's colours come from the theme (--fig, --fig-far on .move-3d). */
function colors(el: HTMLElement): Record<Side, THREE.Color> {
  const cs = getComputedStyle(el);
  const c = (v: string, d: string) => new THREE.Color(cs.getPropertyValue(v).trim() || d);
  const near = c("--fig", "#c6ff3d"), far = c("--fig-far", "#86b82a");
  return { near, far, mid: near.clone().lerp(far, 0.3) };
}
const S = 1 / 30; // grid units to scene units

const v3 = (p: V) => new THREE.Vector3(p[0] * S, p[1] * S, p[2] * S);
const UP = new THREE.Vector3(0, 1, 0);

/** Meshes made once and moved every frame: a pool per kind, hidden when not needed. */
class Pool {
  private items: THREE.Mesh[] = [];
  private used = 0;
  constructor(
    private scene: THREE.Object3D,
    private make: () => THREE.Mesh,
  ) {}
  next() {
    if (this.used === this.items.length) {
      const m = this.make();
      this.scene.add(m);
      this.items.push(m);
    }
    const m = this.items[this.used++];
    m.visible = true;
    return m;
  }
  end() {
    for (let i = this.used; i < this.items.length; i++) this.items[i].visible = false;
    this.used = 0;
  }
  dispose() {
    for (const m of this.items) (m.material as THREE.Material).dispose();
  }
}

function placeRod(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = b.clone().sub(a);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.scale.set(r, Math.max(d.length(), 1e-4), r);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
}

export function Scene3D({ pattern, paused, onDrag }: { pattern: string; paused: boolean; onDrag?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = host.current;
    const p = PATTERNS[pattern];
    if (!el || !p) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 3));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x20242e, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(2.5, 6, 3.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 6;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 });
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9fd0ff, 0.9);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // The floor: a soft disc that catches the shadow.
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64), new THREE.ShadowMaterial({ opacity: 0.35 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const rings = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.24, 96), new THREE.MeshBasicMaterial({ color: colors(el).near, transparent: true, opacity: 0.3 }));
    rings.rotation.x = -Math.PI / 2;
    rings.position.y = 0.002;
    scene.add(rings);

    const figure = new THREE.Group();
    scene.add(figure);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 20);
    const sph = new THREE.SphereGeometry(1, 24, 16);
    const mk = (g: THREE.BufferGeometry, m: THREE.Material) => () => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = true;
      return mesh;
    };
    const col = colors(el);
    const mat = (c: number | THREE.Color, metal = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: metal ? 0.35 : 0.55, metalness: metal });
    const mats = { near: mat(col.near), far: mat(col.far), mid: mat(col.mid), kit: mat(KIT, 0.6), dark: mat(0x3a4152, 0.4) };
    const pools = {
      near: [new Pool(figure, mk(cyl, mats.near)), new Pool(figure, mk(sph, mats.near))],
      far: [new Pool(figure, mk(cyl, mats.far)), new Pool(figure, mk(sph, mats.far))],
      mid: [new Pool(figure, mk(cyl, mats.mid)), new Pool(figure, mk(sph, mats.mid))],
      rod: new Pool(figure, mk(cyl, mats.kit)),
      disc: new Pool(figure, mk(cyl, mats.dark)),
      ball: new Pool(figure, mk(sph, mats.dark)),
      ring: new Pool(figure, mk(new THREE.TorusGeometry(1, 0.22, 12, 32), mats.kit)),
      block: new Pool(figure, mk(new THREE.BoxGeometry(1, 1, 1), mats.dark)),
    };
    const head = new THREE.Mesh(sph, mats.mid);
    head.castShadow = true;
    figure.add(head);

    const draw = (pose: Pose3) => {
      for (const b of pose.bones) {
        const m = pools[b.side][0].next();
        placeRod(m, v3(b.a), v3(b.b), b.r * S);
      }
      for (const j of pose.joints) {
        const m = pools[j.side][1].next();
        m.position.copy(v3(j.p));
        m.scale.setScalar(j.r * S);
      }
      head.position.copy(v3(pose.head));
      head.scale.setScalar(5.6 * S);
      for (const k of pose.kit) drawKit(k);
      for (const s of ["near", "far", "mid"] as const) pools[s].forEach((q) => q.end());
      for (const q of [pools.rod, pools.disc, pools.ball, pools.ring, pools.block]) q.end();
    };
    const drawKit = (k: Kit) => {
      if (k.t === "rod") placeRod(pools.rod.next(), v3(k.a), v3(k.b), k.r * S);
      else if (k.t === "disc") {
        const m = pools.disc.next();
        const c = v3(k.c);
        const w = 1.1 * S;
        const a = c.clone(), b = c.clone();
        if (k.axis === "z") (a.z -= w), (b.z += w);
        else (a.x -= w), (b.x += w);
        placeRod(m, a, b, k.r * S);
      } else if (k.t === "ball") {
        const m = pools.ball.next();
        m.position.copy(v3(k.c));
        m.scale.setScalar(k.r * S);
      } else if (k.t === "ring") {
        const m = pools.ring.next();
        m.position.copy(v3(k.c));
        m.scale.setScalar(k.r * S);
      } else {
        const m = pools.block.next();
        m.position.copy(v3(k.c));
        m.scale.set(k.size[0] * S, k.size[1] * S, k.size[2] * S);
      }
    };

    // Frame the whole move: the 2D box gives its middle and size.
    const [bx, by, bw, bh] = fitBox(p);
    const mid = new THREE.Vector3((bx + bw / 2 - 75) * S, (95 - (by + bh / 2)) * S, 0);
    const half = Math.tan((28 / 2) * (Math.PI / 180));
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    let yaw = 0.62, pitch = 0.2;
    let dragging = false, lastX = 0, lastY = 0, idleSince = performance.now();
    const place = () => {
      // Near enough that the move fills the picture, whichever way it is turned.
      const dist = Math.max((bh * S * 1.1) / (2 * half), (bw * S * 0.95) / (2 * half * camera.aspect)) + 0.45;
      camera.position.set(mid.x + Math.sin(yaw) * Math.cos(pitch) * dist, mid.y + Math.sin(pitch) * dist, mid.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      camera.lookAt(mid);
    };
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const down = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 2) onDrag?.();
      yaw -= dx * 0.01;
      pitch = Math.max(-0.1, Math.min(1.1, pitch + dy * 0.006));
      lastX = e.clientX;
      lastY = e.clientY;
      idleSince = performance.now();
    };
    const up = () => (dragging = false);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);

    let raf = 0;
    const t0 = performance.now();
    let k = reduce ? 1 : 0;
    let baseYaw = yaw;
    const loop = (now: number) => {
      const secs = (now - t0) / 1000;
      if (!paused && !reduce) k = p.cyclic ? (secs / p.period) % 1 : tempo(secs, p.period);
      // Left alone, it turns slowly from one side to the other.
      if (!dragging && !reduce) {
        if (now - idleSince < 60) baseYaw = yaw - Math.sin(secs * 0.35) * 0.55;
        yaw = baseYaw + Math.sin(secs * 0.35) * 0.55;
      }
      place();
      draw(lift(p.frame(k)));
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      Object.values(pools).flat().forEach((q) => q.dispose());
      cyl.dispose();
      sph.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [pattern, paused, reduce, onDrag]);
  return <div ref={host} className="move-3d-canvas" />;
}

/** The 3D figure as the exercise picture. Tap to pause; drag to turn it. */
export default function MoveFigure3D({ pattern, label }: { pattern: string; label: string }) {
  const [paused, setPaused] = useState(false);
  const [turned, setTurned] = useState(false);
  const dragged = useRef(false);
  // The same function every render, so dragging doesn't restart the scene.
  const onDrag = useRef(() => {
    dragged.current = true;
    setTurned(true);
  }).current;
  return (
    <div
      className="ex-hero move-figure move-3d"
      data-testid="move-figure-3d"
      data-move={pattern}
      data-paused={paused ? "true" : "false"}
      role="button"
      tabIndex={0}
      aria-label={t("{name}: how it moves", { name: label })}
      aria-pressed={paused}
      onPointerDown={() => (dragged.current = false)}
      onClick={() => !dragged.current && setPaused((x) => !x)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setPaused((x) => !x)}
    >
      <Scene3D pattern={pattern} paused={paused} onDrag={onDrag} />
      {!turned && (
        <span className="move-3d-hint">
          <Rotate3d size={13} /> {t("Drag to turn")}
        </span>
      )}
      <span className="move-play">{paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}</span>
    </div>
  );
}

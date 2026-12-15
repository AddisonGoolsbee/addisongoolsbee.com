import { AdditiveBlending, BufferAttribute, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Raycaster, RingGeometry, Vector3, type Object3D } from "three";
import { color } from "../../../engine/style";
import { orient } from "../kit/art";
import { lampTrail } from "../kit/cues-trail";
import type { Builder, Spot } from "../kit/types";
import type { darkness } from "./lodestone-lamps";
import { offset, type Frame3 } from "./tick-gate";

type Dark = ReturnType<typeof darkness>;

const ignore = (o: Object3D) => void (o.raycast = () => undefined);

export function trail(b: Builder, dark: Dark, ground: Mesh, spots: Spot[], tint: string) {
  const ray = new Raycaster();
  ground.updateMatrixWorld();
  const placed = spots.map((s) => {
    ray.set(s.at.clone().addScaledVector(s.up, 2), s.up.clone().negate());
    const hit = ray.intersectObject(ground)[0];
    return { at: hit.point, up: hit.face!.normal.clone() };
  });
  lampTrail(b, placed, tint, dark.lamp("dusk", { glow: 0.04, rim: 0.3 }));
}

export function beckon(b: Builder, at: Spot, radius: number, height: number, tint: string) {
  const geo = new CylinderGeometry(radius * 0.8, radius, height, 6, 1, true).translate(0, height / 2, 0);
  const pos = geo.getAttribute("position");
  const base = color(tint);
  const fade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) base.clone().multiplyScalar(1 - pos.getY(i) / height).toArray(fade, i * 3);
  geo.setAttribute("color", new BufferAttribute(fade, 3));
  const mat = new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const beam = new Mesh(geo, mat);
  orient(beam, at, 0.05);
  ignore(beam);
  b.add(beam);
  b.frame((_dt, t) => {
    mat.opacity = b.reduced ? 0.7 : 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2));
  });
  return { done: () => void (beam.visible = false) };
}

export const FLARE = { time: 0.7, rise: 0.9 };

export function flare(b: Builder, at: Spot, radius: number, tint: string) {
  const mat = new MeshBasicMaterial({ color: color(tint), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const ring = new Mesh(new RingGeometry(radius * 0.75, radius, 32).rotateX(-Math.PI / 2), mat);
  orient(ring, at, 0.08);
  ignore(ring);
  ring.visible = false;
  b.add(ring);
  let age = Infinity;
  b.frame((dt) => {
    age += dt;
    const k = age / FLARE.time;
    ring.visible = k < 1;
    if (!ring.visible) return;
    ring.scale.setScalar(b.reduced ? 1.3 : 0.8 + 1.4 * k);
    mat.opacity = 1 - k * k;
  });
  return {
    fire: () => void (age = 0),
    get lit() {
      return ring.visible;
    },
  };
}

export function climbGlow(b: Builder, base: Frame3, half: number, height: number, tint: string) {
  const geo = new PlaneGeometry(half * 2, height, 1, 6).translate(0, height / 2, 0);
  const pos = geo.getAttribute("position");
  const lit = color(tint);
  const shade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) lit.clone().multiplyScalar(1 - 0.8 * (pos.getY(i) / height)).toArray(shade, i * 3);
  geo.setAttribute("color", new BufferAttribute(shade, 3));
  const mat = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const faces = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => {
    const m = new Mesh(geo, mat);
    m.position.copy(offset(base, Math.sin(a) * (half + 0.03), 0, Math.cos(a) * (half + 0.03)));
    m.quaternion.copy(base.q).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), a));
    ignore(m);
    m.visible = false;
    b.add(m);
    return m;
  });
  let on = false;
  let age = 0;
  b.frame((dt, t) => {
    age += dt;
    for (const m of faces) m.visible = on;
    if (!on) return;
    const rise = b.reduced ? 1 : Math.min(1, age / FLARE.rise);
    for (const m of faces) m.scale.set(1, Math.max(1e-3, rise), 1);
    mat.opacity = b.reduced ? 0.25 : 0.22 + 0.5 * (1 - rise) + 0.06 * Math.sin(t * 2.4);
  });
  return {
    set(next: boolean) {
      if (next && !on) age = 0;
      on = next;
    },
    get on() {
      return on;
    },
  };
}

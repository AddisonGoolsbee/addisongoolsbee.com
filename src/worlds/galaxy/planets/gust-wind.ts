import { Box3, BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, Quaternion, Vector3 } from "three";
import { aimPlane, zone, type PlaneZone } from "../../../engine/physics3d";
import { faceted, paint } from "../../../engine/style";
import { Y } from "../kit/art";
import type { Builder } from "../kit/types";

export const BREATH = { period: 4.4, calm: 2.4, ramp: 0.35, slow: 0.7 };

const ease = (x: number) => x * x * (3 - 2 * x);

const phase = (t: number) => ((t % BREATH.period) + BREATH.period) % BREATH.period;
const rampOf = (reduced: boolean) => (reduced ? BREATH.slow : BREATH.ramp);
const calmOf = (reduced: boolean) => BREATH.calm + BREATH.ramp - rampOf(reduced);

export function breath(t: number, reduced: boolean) {
  const ramp = rampOf(reduced);
  const calm = calmOf(reduced);
  const p = phase(t);
  if (p < calm) return 0;
  if (p < calm + ramp) return ease((p - calm) / ramp);
  if (p < BREATH.period - ramp) return 1;
  return ease((BREATH.period - p) / ramp);
}

export function inhale(t: number, reduced: boolean) {
  const k = (phase(t) - calmOf(reduced) + 0.8) / 0.8;
  return k > 0 && k < 1 ? ease(k) : 0;
}

export interface Wind {
  dir: Vector3;
  peak: number;
  still: Vector3;
  zone: PlaneZone;
}

export function wind(b: Builder, region: Box3, still: Vector3, dir: Vector3, peak: number): Wind {
  return { dir: dir.clone().normalize(), peak, still, zone: b.zone(zone.plane(still, region.clone().expandByScalar(0.2), { priority: 2, name: "gust-wind" })) };
}

const blown = new Vector3();

export function blow(winds: Wind[], k: number) {
  for (const w of winds) aimPlane(w.zone, blown.copy(w.still).addScaledVector(w.dir, w.peak * k));
}

function ribbon(b: Builder, tint: string) {
  const key = `gust-ribbon:${tint}`;
  let g = b.kit.shared.get(key);
  if (!g) {
    const geo = new BoxGeometry(0.16, 1.1, 0.02, 1, 3, 1).translate(0, -0.55, 0);
    const pos = geo.getAttribute("position");
    for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * (1 + pos.getY(i) * 0.7));
    b.kit.shared.set(key, (g = paint(faceted(geo), tint, 0.12)));
  }
  return g;
}

function pole(b: Builder) {
  let g = b.kit.shared.get("gust-pole");
  if (!g) b.kit.shared.set("gust-pole", (g = paint(faceted(new CylinderGeometry(0.035, 0.05, 1, 5).translate(0, 0.5, 0)), "dusk", 0.08)));
  return g;
}

function blade(b: Builder) {
  let g = b.kit.shared.get("gust-blade");
  if (!g) b.kit.shared.set("gust-blade", (g = paint(faceted(new ConeGeometry(0.05, 0.42, 3).translate(0, 0.21, 0)), "go", 0.15)));
  return g;
}

export interface Flag {
  pivot: Group;
  still: Quaternion;
  blown: Quaternion;
  seed: number;
}

const DOWN = new Vector3(0, -1, 0);

export function streamer(b: Builder, base: Vector3, up: Vector3, still: Vector3, blown: Vector3, tint: string, seed: number, height = 1.4): Flag {
  const post = new Mesh(pole(b), b.kit.lit);
  post.scale.set(1, height, 1);
  post.position.copy(base);
  post.quaternion.setFromUnitVectors(Y, up);
  const pivot = new Group();
  pivot.position.copy(base).addScaledVector(up, height);
  pivot.add(new Mesh(ribbon(b, tint), b.kit.lit));
  b.add(post, pivot);
  return { pivot, still: new Quaternion().setFromUnitVectors(DOWN, still.clone().normalize()), blown: new Quaternion().setFromUnitVectors(DOWN, blown.clone().normalize()), seed };
}

export function tuft(b: Builder, base: Vector3, up: Vector3, lean: Vector3, seed: number): Flag {
  const pivot = new Group();
  pivot.position.copy(base);
  for (let i = 0; i < 5; i++) {
    const m = new Mesh(blade(b), b.kit.lit);
    const a = i * 1.26 + seed;
    m.position.set(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
    m.rotation.set(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25);
    m.scale.setScalar(0.8 + (i % 3) * 0.2);
    pivot.add(m);
  }
  b.add(pivot);
  const still = new Quaternion().setFromUnitVectors(Y, up);
  const bent = up.clone().addScaledVector(lean.clone().normalize(), 0.9).normalize();
  return { pivot, still, blown: new Quaternion().setFromUnitVectors(Y, bent), seed };
}

const flutter = new Quaternion();
const AXIS = new Vector3(0, 1, 0);

export function wave(flags: Flag[], k: number, t: number, reduced: boolean) {
  for (const f of flags) {
    f.pivot.quaternion.slerpQuaternions(f.still, f.blown, k);
    if (reduced) continue;
    flutter.setFromAxisAngle(AXIS, Math.sin(t * (5 + 9 * k) + f.seed) * (0.15 + 0.5 * k));
    f.pivot.quaternion.multiply(flutter);
  }
}

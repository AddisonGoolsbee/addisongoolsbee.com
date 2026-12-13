import { Box3, Vector3 } from "three";

export type GravityField =
  | { kind: "uniform"; g: Vector3; region?: Box3; falloff?: number }
  | { kind: "point"; center: Vector3; strength: number; radius: number; range: number; name?: string; hold?: number; shade?: Box3; falloff?: number }
  | { kind: "spin"; origin: Vector3; axis: Vector3; omega: number; region?: Box3; falloff?: number };

export const uniform = (g: Vector3, region?: Box3, falloff = 2): GravityField => ({ kind: "uniform", g, region, falloff });

export const planet = (center: Vector3, radius: number, strength: number, range = radius * 3, name?: string, hold?: number, shade?: Box3, falloff = 2): GravityField => ({
  kind: "point",
  center,
  radius,
  strength,
  range,
  name,
  hold,
  shade,
  falloff,
});

export const spin = (origin: Vector3, axis: Vector3, omega: number, region?: Box3, falloff = 2): GravityField => ({
  kind: "spin",
  origin,
  axis: axis.clone().normalize(),
  omega,
  region,
  falloff,
});

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

const tmp = new Vector3();
const HOLD_RAMP = 10;

export function fieldAt(field: GravityField, p: Vector3, out: Vector3) {
  if (field.kind === "uniform") {
    const w = field.region ? 1 - smooth(0, field.falloff ?? 2, field.region.distanceToPoint(p)) : 1;
    return out.copy(field.g).multiplyScalar(w);
  }
  if (field.kind === "spin") {
    const w = field.region ? 1 - smooth(0, field.falloff ?? 2, field.region.distanceToPoint(p)) : 1;
    out.subVectors(p, field.origin);
    return out.addScaledVector(field.axis, -out.dot(field.axis)).multiplyScalar(field.omega * field.omega * w);
  }
  tmp.subVectors(field.center, p);
  const d = tmp.length();
  if (d < 1e-6) return out.set(0, 0, 0);
  const shaded = field.shade ? smooth(0, field.falloff ?? 2, field.shade.distanceToPoint(p)) : 1;
  const fall = field.strength * (field.radius / Math.max(d, field.radius)) ** 2 * (1 - smooth(field.range * 0.7, field.range, d));
  const s = (field.hold === undefined ? fall : Math.max(fall, field.strength * smooth(field.hold, field.hold + HOLD_RAMP, d))) * shaded;
  return out.copy(tmp).multiplyScalar(s / d);
}

const one = new Vector3();

export function gravityAt(fields: readonly GravityField[], p: Vector3, out = new Vector3()) {
  out.set(0, 0, 0);
  for (const f of fields) out.add(fieldAt(f, p, one));
  return out;
}

export function dominantField(fields: readonly GravityField[], p: Vector3) {
  let index = -1;
  let best = 1e-3;
  fields.forEach((f, i) => {
    const s = fieldAt(f, p, one).length();
    if (s > best) {
      best = s;
      index = i;
    }
  });
  return index;
}

export function flight(fields: readonly GravityField[], from: Vector3, velocity: Vector3, time: number, h: number) {
  const p = from.clone();
  const v = velocity.clone();
  const g = new Vector3();
  for (let i = 0, n = Math.round(time / h); i < n; i++) {
    v.addScaledVector(gravityAt(fields, p, g), h);
    p.addScaledVector(v, h);
  }
  return p;
}

export function solveLaunch(fields: readonly GravityField[], from: Vector3, to: Vector3, time: number, h = 1 / 120) {
  const v = new Vector3().subVectors(to, from).divideScalar(time).addScaledVector(gravityAt(fields, from), -time / 2);
  for (let i = 0; i < 24; i++) {
    const miss = new Vector3().subVectors(to, flight(fields, from, v, time, h));
    if (miss.lengthSq() < 1e-8) break;
    v.addScaledVector(miss, 1 / time);
  }
  return v;
}

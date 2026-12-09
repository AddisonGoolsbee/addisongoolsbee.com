import { addScaled, dot, length, normalize, scale, sub, type V3 } from "./vec";

export interface Aimable {
  a: V3;
  b: V3;
  radius: number;
  reach: number;
}

export interface Aim {
  distance: number;
  miss: number;
}

export function aimAt(eye: V3, look: V3, t: Aimable): Aim | null {
  const u = sub(t.b, t.a);
  const w = sub(eye, t.a);
  const uu = dot(u, u);
  const lu = dot(look, u);
  const denom = uu - lu * lu;
  const raw = uu === 0 ? 0 : denom < 1e-9 ? dot(w, u) / uu : (dot(u, w) - lu * dot(look, w)) / denom;
  const k = Math.min(1, Math.max(0, raw));
  const p = addScaled(t.a, u, k);
  const d = sub(p, eye);
  const distance = length(d);
  if (distance > t.reach) return null;
  if (distance < t.radius) return { distance, miss: -1 };
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(scale(d, 1 / distance), look))));
  return { distance, miss: angle - Math.atan2(t.radius, distance) };
}

export function groundHit(eye: V3, look: V3, max: number, surface: (dir: V3) => number, step = 0.08): V3 | null {
  for (let s = step; s <= max; s += step) {
    const p = addScaled(eye, look, s);
    if (length(p) <= surface(normalize(p))) return p;
  }
  return null;
}

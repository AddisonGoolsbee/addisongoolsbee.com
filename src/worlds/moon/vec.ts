export type V3 = [number, number, number];

export const v3 = (x = 0, y = 0, z = 0): V3 => [x, y, z];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const addScaled = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const distance = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const normalize = (a: V3): V3 => scale(a, 1 / length(a));
export const lerp = (a: V3, b: V3, t: number): V3 => addScaled(a, sub(b, a), t);

export const tangent = (v: V3, up: V3): V3 => addScaled(v, up, -dot(v, up));

export const angleBetween = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

export function rotateAround(v: V3, axis: V3, angle: number): V3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = cross(axis, v);
  const d = dot(axis, v) * (1 - c);
  return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
}

export function anyPerpendicular(v: V3): V3 {
  const other: V3 = Math.abs(v[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  return normalize(cross(other, v));
}

export function surfacePoint(origin: V3, heading: V3, arc: number): V3 {
  const up = normalize(origin);
  const axis = normalize(cross(up, normalize(tangent(heading, up))));
  return rotateAround(up, axis, arc);
}

export function headingTowards(from: V3, to: V3): V3 {
  const up = normalize(from);
  return normalize(tangent(sub(to, from), up));
}

export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

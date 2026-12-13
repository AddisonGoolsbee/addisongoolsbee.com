import { identity, mul, origin, type M3, type P3 } from "./lorentz";

export function invert(m: M3, out: M3 = new Float64Array(9)) {
  const r = out === m ? new Float64Array(9) : out;
  r[0] = m[0];
  r[1] = m[3];
  r[2] = m[6];
  r[3] = m[1];
  r[4] = m[4];
  r[5] = m[7];
  r[6] = m[2];
  r[7] = m[5];
  r[8] = m[8];
  if (r !== out) out.set(r);
  return out;
}

export function boost(dx: number, dy: number, out: M3 = new Float64Array(9)) {
  const d = Math.hypot(dx, dy);
  if (d < 1e-12) return identity(out);
  const ux = dx / d;
  const uy = dy / d;
  const c = Math.cos(d);
  const s = Math.sin(d);
  out.set([1 + (c - 1) * ux * ux, (c - 1) * ux * uy, s * ux, (c - 1) * ux * uy, 1 + (c - 1) * uy * uy, s * uy, -s * ux, -s * uy, c]);
  return out;
}

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function expPoint(dx: number, dy: number, out: P3 = [0, 0, 0]): P3 {
  const d = Math.hypot(dx, dy);
  const k = d < 1e-12 ? 1 : Math.sin(d) / d;
  out[0] = dx * k;
  out[1] = dy * k;
  out[2] = Math.cos(d);
  return out;
}

export function logPoint(p: ArrayLike<number>, out: [number, number] = [0, 0]): [number, number] {
  const s = Math.hypot(p[0], p[1]);
  const k = s < 1e-12 ? 1 : Math.atan2(s, p[2]) / s;
  out[0] = p[0] * k;
  out[1] = p[1] * k;
  return out;
}

export function farPoint(p: ArrayLike<number>, out: [number, number] = [0, 0]): [number, number] {
  const s = Math.hypot(p[0], p[1]);
  const d = Math.atan2(s, p[2]);
  const k = s < 1e-12 ? 0 : -(2 * Math.PI - d) / s;
  out[0] = p[0] * k;
  out[1] = p[1] * k;
  return out;
}

export const distance = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

export function split(m: M3) {
  const [dx, dy] = logPoint(origin(m));
  const rest = mul(invert(boost(dx, dy)), m);
  return { dx, dy, angle: Math.atan2(rest[3], rest[0]) };
}

export function renormalize(m: M3) {
  const t = [m[2], m[5], m[8]];
  const nt = Math.sqrt(dot(t, t));
  for (let i = 0; i < 3; i++) t[i] /= nt;
  const x = [m[0], m[3], m[6]];
  let k = dot(x, t);
  for (let i = 0; i < 3; i++) x[i] -= k * t[i];
  const nx = Math.sqrt(dot(x, x));
  for (let i = 0; i < 3; i++) x[i] /= nx;
  const y = [m[1], m[4], m[7]];
  k = dot(y, t);
  const kx = dot(y, x);
  for (let i = 0; i < 3; i++) y[i] -= k * t[i] + kx * x[i];
  const ny = Math.sqrt(dot(y, y));
  for (let i = 0; i < 3; i++) y[i] /= ny;
  m.set([x[0], y[0], t[0], x[1], y[1], t[1], x[2], y[2], t[2]]);
  return m;
}

export function kleinPoint(kx: number, ky: number, out: P3 = [0, 0, 0]): P3 {
  const w = 1 / Math.sqrt(1 + kx * kx + ky * ky);
  out[0] = kx * w;
  out[1] = ky * w;
  out[2] = w;
  return out;
}

export const EXTENT = 1.05;

export function images(p: ArrayLike<number>, center: ArrayLike<number>, image: 0 | 1, out: [number, number] = [0, 0]): [number, number] {
  const near = logPoint(p, [0, 0]);
  const far = farPoint(p, [0, 0]);
  const dc = Math.atan2(Math.hypot(center[0], center[1]), center[2]);
  let pick = image === 0 ? near : far;
  if (dc > Math.PI - EXTENT) {
    const [cx, cy] = image === 0 ? logPoint(center) : farPoint(center);
    pick = Math.hypot(near[0] - cx, near[1] - cy) <= Math.hypot(far[0] - cx, far[1] - cy) ? near : far;
  }
  out[0] = pick[0];
  out[1] = pick[1];
  return out;
}

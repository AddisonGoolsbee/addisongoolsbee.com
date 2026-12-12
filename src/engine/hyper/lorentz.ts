export type M3 = Float64Array;
export type P3 = [number, number, number];

export const identity = (out: M3 = new Float64Array(9)) => {
  out.fill(0);
  out[0] = out[4] = out[8] = 1;
  return out;
};

export function mul(a: M3, b: M3, out: M3 = new Float64Array(9)) {
  const r = out === a || out === b ? new Float64Array(9) : out;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  if (r !== out) out.set(r);
  return out;
}

export function invert(m: M3, out: M3 = new Float64Array(9)) {
  const r = out === m ? new Float64Array(9) : out;
  r[0] = m[0];
  r[1] = m[3];
  r[2] = -m[6];
  r[3] = m[1];
  r[4] = m[4];
  r[5] = -m[7];
  r[6] = -m[2];
  r[7] = -m[5];
  r[8] = m[8];
  if (r !== out) out.set(r);
  return out;
}

export function rotation(angle: number, out: M3 = new Float64Array(9)) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  out.set([c, -s, 0, s, c, 0, 0, 0, 1]);
  return out;
}

export function boost(dx: number, dy: number, out: M3 = new Float64Array(9)) {
  const d = Math.hypot(dx, dy);
  if (d < 1e-12) return identity(out);
  const ux = dx / d;
  const uy = dy / d;
  const ch = Math.cosh(d);
  const sh = Math.sinh(d);
  out.set([1 + (ch - 1) * ux * ux, (ch - 1) * ux * uy, sh * ux, (ch - 1) * ux * uy, 1 + (ch - 1) * uy * uy, sh * uy, sh * ux, sh * uy, ch]);
  return out;
}

export const minkowski = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] - a[2] * b[2];

export function apply(m: M3, p: ArrayLike<number>, out: P3 = [0, 0, 0]): P3 {
  const x = p[0];
  const y = p[1];
  const w = p[2];
  out[0] = m[0] * x + m[1] * y + m[2] * w;
  out[1] = m[3] * x + m[4] * y + m[5] * w;
  out[2] = m[6] * x + m[7] * y + m[8] * w;
  return out;
}

export const origin = (m: M3, out: P3 = [0, 0, 0]): P3 => {
  out[0] = m[2];
  out[1] = m[5];
  out[2] = m[8];
  return out;
};

export function expPoint(dx: number, dy: number, out: P3 = [0, 0, 0]): P3 {
  const d = Math.hypot(dx, dy);
  const k = d < 1e-12 ? 1 : Math.sinh(d) / d;
  out[0] = dx * k;
  out[1] = dy * k;
  out[2] = Math.cosh(d);
  return out;
}

export function logPoint(p: ArrayLike<number>, out: [number, number] = [0, 0]): [number, number] {
  const s = Math.hypot(p[0], p[1]);
  const k = s < 1e-12 ? 1 : Math.asinh(s) / s;
  out[0] = p[0] * k;
  out[1] = p[1] * k;
  return out;
}

export function distance(a: ArrayLike<number>, b: ArrayLike<number>) {
  return Math.acosh(Math.max(1, -minkowski(a, b)));
}

export function split(m: M3) {
  const [dx, dy] = logPoint(origin(m));
  const rest = mul(invert(boost(dx, dy)), m);
  return { dx, dy, angle: Math.atan2(rest[3], rest[0]) };
}

export function renormalize(m: M3) {
  const t = [m[2], m[5], m[8]];
  const nt = Math.sqrt(-minkowski(t, t));
  t[0] /= nt;
  t[1] /= nt;
  t[2] /= nt;
  const x = [m[0], m[3], m[6]];
  let k = minkowski(x, t);
  for (let i = 0; i < 3; i++) x[i] += k * t[i];
  const nx = Math.sqrt(minkowski(x, x));
  for (let i = 0; i < 3; i++) x[i] /= nx;
  const y = [m[1], m[4], m[7]];
  k = minkowski(y, t);
  const kx = minkowski(y, x);
  for (let i = 0; i < 3; i++) y[i] += k * t[i] - kx * x[i];
  const ny = Math.sqrt(minkowski(y, y));
  for (let i = 0; i < 3; i++) y[i] /= ny;
  m.set([x[0], y[0], t[0], x[1], y[1], t[1], x[2], y[2], t[2]]);
  return m;
}

export function kleinPoint(kx: number, ky: number, out: P3 = [0, 0, 0]): P3 {
  const w = 1 / Math.sqrt(1 - kx * kx - ky * ky);
  out[0] = kx * w;
  out[1] = ky * w;
  out[2] = w;
  return out;
}

export function lineNormal(a: ArrayLike<number>, b: ArrayLike<number>, out: P3 = [0, 0, 0]): P3 {
  const x = a[1] * b[2] - a[2] * b[1];
  const y = a[2] * b[0] - a[0] * b[2];
  const z = -(a[0] * b[1] - a[1] * b[0]);
  const n = Math.sqrt(x * x + y * y - z * z);
  out[0] = x / n;
  out[1] = y / n;
  out[2] = z / n;
  return out;
}

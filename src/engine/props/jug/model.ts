import { Vector3 } from "three";

export const JUG = {
  shellMass: 0.8,
  capacity: 0.0182,
  density: 1000,
  wall: 0.005,
  mouth: { radius: 0.028, y: 0.508 },
  discharge: 0.62,
  glug: 0.55,
  sloshDamping: 0.05,
  sloshMass: 0.35,
  escape: 0.6,
  maxTilt: Math.tan((55 * Math.PI) / 180),
  wobble: 3,
  settle: 20,
  tipAt: (55 * Math.PI) / 180,
  rightAt: (20 * Math.PI) / 180,
  blobBelow: 0.6,
  slices: 64,
};

export const OUTER: [number, number][] = [
  [0, 0],
  [0.115, 0],
  [0.131, 0.01],
  [0.137, 0.035],
  [0.137, 0.12],
  [0.129, 0.13],
  [0.129, 0.15],
  [0.137, 0.16],
  [0.137, 0.25],
  [0.129, 0.26],
  [0.129, 0.28],
  [0.137, 0.29],
  [0.137, 0.355],
  [0.122, 0.392],
  [0.09, 0.425],
  [0.052, 0.447],
  [0.034, 0.455],
  [0.034, 0.492],
  [0.041, 0.497],
  [0.041, 0.508],
  [0.028, 0.51],
  [0.028, 0.47],
];

export const HULL_PROFILE: [number, number][] = [
  [0.115, 0],
  [0.131, 0.01],
  [0.137, 0.035],
  [0.137, 0.355],
  [0.122, 0.392],
  [0.09, 0.425],
  [0.052, 0.447],
  [0.041, 0.497],
  [0.041, 0.51],
];

const BASE = 0.006;

const NECK = OUTER[17][0] - JUG.wall;

export function innerRadius(y: number) {
  if (y <= BASE || y >= JUG.mouth.y) return 0;
  for (let i = 1; i < 17; i++) {
    const [r0, y0] = OUTER[i];
    const [r1, y1] = OUTER[i + 1];
    if (y >= y0 && y <= y1) return Math.max(0, r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-9, y1 - y0) - JUG.wall);
  }
  return NECK;
}

export const INNER: [number, number][] = [
  [0, BASE],
  ...OUTER.slice(1, 18).map(([r, y]) => [r - JUG.wall, Math.max(BASE, y)] as [number, number]),
  [NECK, JUG.mouth.y - 0.002],
  [0, JUG.mouth.y - 0.002],
];

export interface Slices {
  y: Float64Array;
  r: Float64Array;
  dy: number;
  volume: number;
}

export function slices(n = JUG.slices): Slices {
  const y = new Float64Array(n);
  const r = new Float64Array(n);
  const dy = (JUG.mouth.y - BASE) / n;
  let volume = 0;
  for (let i = 0; i < n; i++) {
    y[i] = BASE + (i + 0.5) * dy;
    r[i] = innerRadius(y[i]);
    volume += Math.PI * r[i] * r[i] * dy;
  }
  return { y, r, dy, volume };
}

export const SLICES = slices();

export interface Level {
  d: number;
  com: Vector3;
}

function area(r: number, c: number) {
  if (c >= r) return Math.PI * r * r;
  if (c <= -r) return 0;
  return r * r * Math.acos(-c / r) + c * Math.sqrt(r * r - c * c);
}

function moment(r: number, c: number) {
  if (c >= r || c <= -r) return 0;
  return (-(2 / 3) * (r * r - c * c) ** 1.5) / area(r, c);
}

function integral(r: number, c: number) {
  if (c >= r) return Math.PI * r * r * c;
  if (c <= -r) return 0;
  const s = Math.sqrt(r * r - c * c);
  return r * r * (c * Math.acos(-c / r) + s) - (s * s * s) / 3;
}

export function below(n: Vector3, d: number, s: Slices = SLICES, com?: Vector3) {
  const m = Math.hypot(n.x, n.z);
  const ux = m > 1e-9 ? n.x / m : 0;
  const uz = m > 1e-9 ? n.z / m : 0;
  const half = s.dy / 2;
  let v = 0;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < s.y.length; i++) {
    const r = s.r[i];
    if (r <= 0) continue;
    const y = s.y[i];
    let a: number;
    let t = 0;
    if (m <= 1e-9) {
      const z = d / n.y;
      a = Math.PI * r * r * Math.min(1, Math.max(0, n.y > 0 ? (z - y + half) / s.dy : (y + half - z) / s.dy));
    } else {
      const cb = (d - n.y * (y - half)) / m;
      const ct = (d - n.y * (y + half)) / m;
      const cm = (d - n.y * y) / m;
      a = Math.abs(ct - cb) > 1e-9 ? (integral(r, ct) - integral(r, cb)) / (ct - cb) : area(r, cm);
      t = moment(r, cm);
    }
    const dv = a * s.dy;
    v += dv;
    mx += dv * t;
    my += dv * y;
  }
  if (com) com.set(v > 0 ? (mx / v) * ux : 0, v > 0 ? my / v : 0, v > 0 ? (mx / v) * uz : 0);
  return v;
}

export function level(n: Vector3, volume: number, s: Slices = SLICES, com = new Vector3()): Level {
  let lo = Infinity;
  let hi = -Infinity;
  const m = Math.hypot(n.x, n.z);
  for (let i = 0; i < s.y.length; i++) {
    if (s.r[i] <= 0) continue;
    const half = Math.abs(n.y) * (s.dy / 2);
    const p = n.y * s.y[i];
    lo = Math.min(lo, p - m * s.r[i] - half);
    hi = Math.max(hi, p + m * s.r[i] + half);
  }
  if (volume <= 0) return { d: lo, com: com.set(0, 0, 0) };
  if (volume >= s.volume) {
    below(n, hi, s, com);
    return { d: hi, com };
  }
  let flo = -volume;
  let fhi = s.volume - volume;
  let side = 0;
  let d = lo;
  for (let i = 0; i < 40 && hi - lo > 1e-7; i++) {
    d = (lo * fhi - hi * flo) / (fhi - flo);
    const f = below(n, d, s) - volume;
    if (Math.abs(f) < 1e-9) break;
    if (f < 0) {
      lo = d;
      flo = f;
      if (side === -1) fhi /= 2;
      side = -1;
    } else {
      hi = d;
      fhi = f;
      if (side === 1) flo /= 2;
      side = 1;
    }
  }
  below(n, d, s, com);
  return { d, com };
}

export interface MassProps {
  mass: number;
  water: number;
  com: number;
  waterCom: number;
  inertia: [number, number, number];
}

function shellRings() {
  const rings: { r: number; y: number; w: number }[] = [];
  let total = 0;
  for (let i = 0; i + 1 < OUTER.length; i++) {
    const [r0, y0] = OUTER[i];
    const [r1, y1] = OUTER[i + 1];
    const len = Math.hypot(r1 - r0, y1 - y0);
    const r = (r0 + r1) / 2;
    const w = 2 * Math.PI * r * len;
    rings.push({ r, y: (y0 + y1) / 2, w });
    total += w;
  }
  for (const ring of rings) ring.w /= total;
  return rings;
}

const RINGS = shellRings();
export const SHELL_COM = RINGS.reduce((s, r) => s + r.y * r.w, 0);

export function massProps(fill: number, s: Slices = SLICES): MassProps {
  const f = Math.min(1, Math.max(0, fill));
  const volume = f * JUG.capacity;
  const water = volume * JUG.density;
  const up = new Vector3(0, 1, 0);
  const lv = level(up, volume, s);
  const waterCom = volume > 0 ? lv.com.y : 0;
  const mass = JUG.shellMass + water;
  const com = (JUG.shellMass * SHELL_COM + water * waterCom) / mass;
  let ixx = 0;
  let iyy = 0;
  for (const ring of RINGS) {
    const dm = ring.w * JUG.shellMass;
    iyy += dm * ring.r * ring.r;
    ixx += dm * (ring.r * ring.r * 0.5 + (ring.y - com) ** 2);
  }
  for (let i = 0; i < s.y.length; i++) {
    const r = s.r[i];
    const top = s.y[i] + s.dy / 2;
    const bottom = s.y[i] - s.dy / 2;
    const h = Math.max(0, Math.min(top, lv.d) - bottom);
    if (h <= 0 || r <= 0) continue;
    const dm = Math.PI * r * r * h * JUG.density;
    const y = bottom + h / 2;
    iyy += dm * r * r * 0.5;
    ixx += dm * (r * r * 0.25 + (y - com) ** 2 + (h * h) / 12);
  }
  return { mass, water, com, waterCom, inertia: [ixx, iyy, ixx] };
}

export function spillRate(depth: number, g: number, o = { radius: JUG.mouth.radius, discharge: JUG.discharge, glug: JUG.glug }) {
  if (g <= 0 || depth <= -o.radius) return 0;
  const wet = Math.min(1, (depth + o.radius) / (2 * o.radius));
  const head = depth + o.radius;
  return o.discharge * Math.PI * o.radius * o.radius * wet * Math.sqrt(2 * g * head) * o.glug;
}

export function sloshOmega(g: number, depth: number, radius = 0.132) {
  const k = 1.841 / radius;
  return Math.sqrt(Math.max(0, g) * k * Math.tanh(k * Math.max(0.005, depth)));
}

export const SLOSH_K = 1.841 / 0.132;

export interface Slosh {
  d: Vector3;
  v: Vector3;
}

const acc = new Vector3();

export function sloshStep(s: Slosh, push: Vector3, omega: number, zeta: number, h: number) {
  acc.copy(s.d).multiplyScalar(-omega * omega).addScaledVector(s.v, -2 * zeta * omega).sub(push);
  s.v.addScaledVector(acc, h);
  s.d.addScaledVector(s.v, h);
  const limit = JUG.maxTilt / SLOSH_K;
  if (s.d.length() > limit) {
    s.d.setLength(limit);
    s.v.multiplyScalar(0.5);
  }
  return s;
}

export function sloshNormal(up: Vector3, d: Vector3, out = new Vector3()) {
  return out.copy(up).addScaledVector(d, -SLOSH_K).normalize();
}

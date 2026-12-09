import { ANTE, COLUMN, CRATES, EYE, SLAB, type V3 } from "./layout";
import { POSITIONS } from "./lock";

export interface MushroomCluster {
  x: number;
  z: number;
  count: number;
}

export interface Lamp {
  angle: number;
  y: number;
  inset?: number;
}

export const mushrooms: MushroomCluster[] = [
  { x: 4.7, z: -2.9, count: 5 },
  { x: 1.9, z: 5.2, count: 4 },
  { x: -4.4, z: 3.9, count: 2 },
];

export const lamps: Lamp[] = [
  { angle: -152, y: 3.05 },
  { angle: 152, y: 3.05 },
  { angle: -98, y: 3.5, inset: 0.68 },
  { angle: 80, y: 2.75 },
  { angle: -38, y: 2.9 },
  { angle: 30, y: 2.9 },
];

export const lampPosition = (lamp: Lamp, inset = 0.42): V3 => {
  const a = (lamp.angle * Math.PI) / 180;
  const r = ANTE.r - inset;
  return [Math.sin(a) * r, lamp.y, -Math.cos(a) * r];
};

export const footprints = { x: 2.4, z: 1.1 };
export const muralEye: V3 = [footprints.x, EYE, footprints.z];
export const muralNumber = "23";
export const muralAim: V3 = [-6.1, 1.25, -0.2];
export const muralSpan = { height: 0.52, gap: 0.12 };

export const clues = [
  { color: "turquoise", icon: "mushroom" },
  { color: "gold", icon: "lamp" },
  { color: "moon", icon: "eye" },
] as const;

export const combinationOf = (data: { mushrooms: MushroomCluster[]; lamps: Lamp[]; mural: string }) => [
  data.mushrooms.reduce((sum, c) => sum + c.count, 0) % POSITIONS,
  data.lamps.length % POSITIONS,
  Number(data.mural) % POSITIONS,
];

export const combination = combinationOf({ mushrooms, lamps, mural: muralNumber });

type Stroke = [number, number][];

const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 14): Stroke =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

export const glyphs: Record<string, Stroke[]> = {
  "2": [[...arc(0.3, 0.72, 0.28, Math.PI * 0.95, -Math.PI * 0.28), [0.02, 0], [0.6, 0]]],
  "3": [arc(0.3, 0.75, 0.25, Math.PI * 0.9, -Math.PI * 0.5), arc(0.3, 0.26, 0.26, Math.PI * 0.5, -Math.PI * 0.85)],
};

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3) => mul(a, 1 / Math.hypot(...a));

export function viewBasis(eye: V3, aim: V3) {
  const forward = unit(sub(aim, eye));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  return { forward, right, up };
}

export function glyphRays(text: string, eye: V3, aim: V3, span = muralSpan) {
  const { forward, right, up } = viewBasis(eye, aim);
  const width = text.length * 0.62 + (text.length - 1) * span.gap;
  const toRay = (u: number, v: number) =>
    unit(add(forward, add(mul(right, (u - width / 2) * span.height), mul(up, (v - 0.5) * span.height))));
  const strokes: Stroke[] = [];
  [...text].forEach((ch, i) => {
    const x0 = i * (0.62 + span.gap);
    for (const stroke of glyphs[ch]) strokes.push(stroke.map(([u, v]) => [u + x0, v]));
  });
  return { strokes, toRay, basis: { forward, right, up } };
}

export type Surface =
  | { kind: "box"; min: V3; max: V3 }
  | { kind: "cylinder"; x: number; z: number; r: number; y0: number; y1: number }
  | { kind: "floor" }
  | { kind: "slab" };

export const muralSurfaces: Surface[] = [
  { kind: "floor" },
  { kind: "slab" },
  { kind: "cylinder", x: COLUMN.x, z: COLUMN.z, r: COLUMN.r, y0: 0, y1: ANTE.ceiling },
  ...CRATES.map((c) => ({ kind: "box" as const, min: c.min, max: c.max })),
];

export interface Hit {
  t: number;
  normal: V3;
  surface: number;
}

function hitSurface(o: V3, d: V3, s: Surface): { t: number; normal: V3 } | null {
  if (s.kind === "floor") {
    if (d[1] >= 0) return null;
    return { t: -o[1] / d[1], normal: [0, 1, 0] };
  }
  if (s.kind === "slab") {
    if (d[0] >= 0) return null;
    const t = (SLAB.x - o[0]) / d[0];
    const p = add(o, mul(d, t));
    if (p[2] < SLAB.z0 || p[2] > SLAB.z1 || p[1] < 0 || p[1] > SLAB.y1) return null;
    return { t, normal: [1, 0, 0] };
  }
  if (s.kind === "cylinder") {
    const ox = o[0] - s.x;
    const oz = o[2] - s.z;
    const a = d[0] * d[0] + d[2] * d[2];
    const b = 2 * (ox * d[0] + oz * d[2]);
    const c = ox * ox + oz * oz - s.r * s.r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t <= 0) return null;
    const p = add(o, mul(d, t));
    if (p[1] < s.y0 || p[1] > s.y1) return null;
    return { t, normal: unit([p[0] - s.x, 0, p[2] - s.z]) };
  }
  let t0 = -Infinity;
  let t1 = Infinity;
  let normal: V3 = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-9) {
      if (o[k] < s.min[k] || o[k] > s.max[k]) return null;
      continue;
    }
    let a = (s.min[k] - o[k]) / d[k];
    let b = (s.max[k] - o[k]) / d[k];
    let sign = -1;
    if (a > b) {
      [a, b] = [b, a];
      sign = 1;
    }
    if (a > t0) {
      t0 = a;
      normal = [0, 0, 0];
      normal[k] = sign;
    }
    t1 = Math.min(t1, b);
  }
  if (t0 > t1 || t0 <= 0) return null;
  return { t: t0, normal };
}

export function castRay(o: V3, d: V3, surfaces: Surface[] = muralSurfaces): Hit | null {
  let best: Hit | null = null;
  surfaces.forEach((s, i) => {
    const h = hitSurface(o, d, s);
    if (h && h.t > 0 && (!best || h.t < best.t)) best = { t: h.t, normal: h.normal, surface: i };
  });
  return best;
}

const STRIPS = 5;

export interface Mural {
  positions: number[];
  normals: number[];
  surfaces: Set<number>;
  samples: { glyph: [number, number]; point: V3 }[];
}

export function buildMural(text = muralNumber, eye = muralEye, aim = muralAim, width = 0.1, stepLen = 0.015): Mural {
  const { strokes, toRay } = glyphRays(text, eye, aim);
  const mural: Mural = { positions: [], normals: [], surfaces: new Set(), samples: [] };
  const project = (u: number, v: number) => {
    const d = toRay(u, v);
    const hit = castRay(eye, d);
    return hit && { p: add(eye, mul(d, hit.t - 0.016 / Math.max(0.12, Math.abs(dot(d, hit.normal))))), hit };
  };
  for (const stroke of strokes) {
    const pts: [number, number][] = [];
    for (let i = 0; i < stroke.length - 1; i++) {
      const [ax, ay] = stroke[i];
      const [bx, by] = stroke[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / stepLen));
      for (let k = 0; k < n; k++) pts.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    }
    pts.push(stroke[stroke.length - 1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const px = -(by - ay) / len;
      const py = (bx - ax) / len;
      const ex = ((bx - ax) / len) * (width / 4);
      const ey = ((by - ay) / len) * (width / 4);
      let kept = false;
      for (let j = 0; j < STRIPS; j++) {
        const o0 = width * (j / STRIPS - 0.5);
        const o1 = width * ((j + 1) / STRIPS - 0.5);
        const corners = [
          project(ax + px * o0 - ex, ay + py * o0 - ey),
          project(bx + px * o0 + ex, by + py * o0 + ey),
          project(bx + px * o1 + ex, by + py * o1 + ey),
          project(ax + px * o1 - ex, ay + py * o1 - ey),
        ];
        if (corners.some((c) => !c)) continue;
        const cs = corners as { p: V3; hit: Hit }[];
        if (cs.some((c) => c.hit.surface !== cs[0].hit.surface)) continue;
        const normal = cs[0].hit.normal;
        for (const k of [0, 1, 2, 0, 2, 3]) {
          mural.positions.push(...cs[k].p);
          mural.normals.push(...normal);
        }
        mural.surfaces.add(cs[0].hit.surface);
        kept = true;
      }
      if (!kept) continue;
      const center = project(ax, ay);
      if (center) mural.samples.push({ glyph: [ax, ay], point: center.p });
    }
  }
  return mural;
}

export function viewedFrom(eye: V3, aim: V3, point: V3, span = muralSpan, text = muralNumber) {
  const { forward, right, up } = viewBasis(muralEye, aim);
  const d = sub(point, eye);
  const z = dot(d, forward);
  const width = text.length * 0.62 + (text.length - 1) * span.gap;
  return [dot(d, right) / z / span.height + width / 2, dot(d, up) / z / span.height + 0.5] as [number, number];
}

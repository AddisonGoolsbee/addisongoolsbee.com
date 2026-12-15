import * as THREE from "three";
import { assemble, chamferBox, lathe, part, rod, type RGB } from "../../engine/style/shapes";
import { Builder, color, hash } from "./geo";
import type { V3 } from "./layout";
import { sunBake } from "./space";

const HULL = color("#e9e6dd");
const HULL_DIM = color("#b9bdc9");
const BAND = color("#8d93a8");
const FOIL = color("#d9ae55");
const TRUSS = color("#9aa0b2");
const CELL = color("#2a3f86");
const CELL_HI = color("#4f72c9");
const RADIATOR = color("#f4f1ea");
const GLASS = color("#0e1838");
const WINDOW = color("#ffd89a");
const POD = color("#ff4d6d");
const HATCH = color("#2fc6b3");
const RIM = color("#363d52");

type Axis = 0 | 1 | 2;
const FRAMES: Record<Axis, [V3, V3, V3]> = {
  0: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  1: [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
  2: [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
};

const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

function face(b: Builder, pts: V3[], inside: V3, col: THREE.Color, glow = 0) {
  const [p0, p1, p2] = pts;
  const n = new THREE.Vector3(...p1).sub(new THREE.Vector3(...p0)).cross(new THREE.Vector3(...p2).sub(new THREE.Vector3(...p0)));
  const mid = pts.reduce<V3>((s, p) => plus(s, p, 1 / pts.length), [0, 0, 0]);
  const out = n.dot(new THREE.Vector3(...mid).sub(new THREE.Vector3(...inside))) >= 0 ? pts : [...pts].reverse();
  if (out.length === 3) b.tri(out[0], out[1], out[2], col, glow);
  else b.quad(out[0], out[1], out[2], out[3], col, glow);
}

interface Module {
  axis: Axis;
  center: V3;
  from: number;
  to: number;
  r: number;
  sides: number;
  col: THREE.Color;
  caps?: [number, number];
  bands?: number[];
}

function module(b: Builder, m: Module) {
  const [A, P, Q] = FRAMES[m.axis];
  const point = (a: number, rr: number, i: number): V3 => {
    const t = ((i + 0.5) / m.sides) * Math.PI * 2;
    return plus(plus(plus(m.center, A, a), P, Math.cos(t) * rr), Q, Math.sin(t) * rr);
  };
  const axisAt = (a: number) => plus(m.center, A, a);
  const mid = axisAt((m.from + m.to) / 2);
  const tone = (i: number, k: number) => m.col.clone().multiplyScalar(0.9 + 0.18 * hash(i, k, m.center[0] + m.center[2]));
  const [cap0, cap1] = m.caps ?? [0, 0];
  for (let i = 0; i < m.sides; i++) {
    face(b, [point(m.from, m.r, i), point(m.from, m.r, i + 1), point(m.to, m.r, i + 1), point(m.to, m.r, i)], mid, tone(i, 1));
    face(b, [point(m.from, m.r, i), point(m.from, m.r, i + 1), point(m.from - cap0, m.r * 0.45, i + 1), point(m.from - cap0, m.r * 0.45, i)], mid, tone(i, 2));
    face(b, [point(m.to, m.r, i), point(m.to, m.r, i + 1), point(m.to + cap1, m.r * 0.45, i + 1), point(m.to + cap1, m.r * 0.45, i)], mid, tone(i, 3));
    face(b, [axisAt(m.from - cap0), point(m.from - cap0, m.r * 0.45, i), point(m.from - cap0, m.r * 0.45, i + 1)], mid, BAND);
    face(b, [axisAt(m.to + cap1), point(m.to + cap1, m.r * 0.45, i), point(m.to + cap1, m.r * 0.45, i + 1)], mid, BAND);
    for (const a of m.bands ?? []) {
      face(b, [point(a - 0.16, m.r * 1.05, i), point(a - 0.16, m.r * 1.05, i + 1), point(a + 0.16, m.r * 1.05, i + 1), point(a + 0.16, m.r * 1.05, i)], axisAt(a), BAND);
    }
  }
}

function sheet(b: Builder, o: V3, u: V3, v: V3, col: THREE.Color, glow = 0) {
  const a = o;
  const c = plus(plus(o, u), v);
  b.quad(a, plus(o, u), c, plus(o, v), col, glow);
  b.quad(a, plus(o, v), c, plus(o, u), col.clone().multiplyScalar(0.55), glow);
}

function strut(b: Builder, from: V3, to: V3, r = 0.05) {
  b.tube(from, to, r, 4, TRUSS);
}

const TRUSS_Y = 10.5;
const TRUSS_Z = -20;
const TRUSS_HALF = 0.7;
const TRUSS_END = 35;

function truss(b: Builder) {
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const at = (x: number, [cy, cz]: [number, number]): V3 => [x, TRUSS_Y + cy * TRUSS_HALF, TRUSS_Z + cz * TRUSS_HALF];
  for (const c of corners) b.box(plus(at(-TRUSS_END, c), [0, -0.07, -0.07]), plus(at(TRUSS_END, c), [0, 0.07, 0.07]), TRUSS, 0, 0.04);
  const bay = 1.75;
  for (let x = -TRUSS_END; x < TRUSS_END - 0.01; x += bay) {
    for (let k = 0; k < 4; k++) {
      const c0 = corners[k];
      const c1 = corners[(k + 1) % 4];
      strut(b, at(x, c0), at(x, c1));
      strut(b, at(x, k % 2 ? c0 : c1), at(x + bay, k % 2 ? c1 : c0));
    }
  }
  for (const s of [-1, 1]) {
    module(b, { axis: 0, center: [0, TRUSS_Y, TRUSS_Z], from: s * 26.5 - 0.6, to: s * 26.5 + 0.6, r: 1.25, sides: 8, col: FOIL });
    module(b, { axis: 0, center: [0, TRUSS_Y, TRUSS_Z], from: s * 7 - 0.5, to: s * 7 + 0.5, r: 1.05, sides: 8, col: HULL_DIM });
  }
}

const WING_TILT = 0.4;
const WING_WIDTH = 3.2;
const WING_LEN = 13;

function wing(b: Builder, x: number, dir: number) {
  const root = TRUSS_Y + dir * 1.4;
  strut(b, [x, TRUSS_Y + dir * TRUSS_HALF, TRUSS_Z], [x, root + dir * WING_LEN, TRUSS_Z], 0.09);
  const cells = 10;
  const step = WING_LEN / cells;
  for (const side of [-1, 1]) {
    const across: V3 = [side * Math.cos(WING_TILT) * WING_WIDTH, 0, -side * Math.sin(WING_TILT) * WING_WIDTH];
    for (let i = 0; i < cells; i++) {
      sheet(b, [x + side * 0.12, root + dir * i * step, TRUSS_Z], across, [0, dir * step * 0.94, 0], i % 4 === 1 ? CELL_HI : CELL, -0.2);
    }
    const tip: V3 = [x + side * 0.12, root + dir * WING_LEN, TRUSS_Z];
    b.box(plus(tip, [Math.min(0, across[0]), -0.06, Math.min(0, across[2]) - 0.04]), plus(tip, [Math.max(0, across[0]), 0.06, Math.max(0, across[2]) + 0.04]), FOIL);
  }
}

function radiators(b: Builder, x0: number, x1: number) {
  const z = TRUSS_Z - TRUSS_HALF - 0.1;
  strut(b, [(x0 + x1) / 2, TRUSS_Y, z + 0.1], [(x0 + x1) / 2, TRUSS_Y, z - 1.2], 0.08);
  for (let i = 0; i < 4; i++) {
    const zi = z - 1.2 - i * 1.55;
    sheet(b, [x0, TRUSS_Y - 0.02 + i * 0.12, zi], [x1 - x0, 0, 0], [0, 0.06, -1.45], RADIATOR);
    b.box([x0, TRUSS_Y + i * 0.12 - 0.03, zi - 0.05], [x1, TRUSS_Y + i * 0.12 + 0.05, zi + 0.05], BAND);
  }
}

function dish(b: Builder, base: V3, dir: V3, r: number) {
  const n = new THREE.Vector3(...dir).normalize();
  const ref = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = ref.clone().cross(n).normalize();
  const v = n.clone().cross(u).normalize();
  const rim = (i: number): V3 => {
    const t = (i / 10) * Math.PI * 2;
    return [base[0] + n.x * r * 0.42 + (u.x * Math.cos(t) + v.x * Math.sin(t)) * r, base[1] + n.y * r * 0.42 + (u.y * Math.cos(t) + v.y * Math.sin(t)) * r, base[2] + n.z * r * 0.42 + (u.z * Math.cos(t) + v.z * Math.sin(t)) * r];
  };
  for (let i = 0; i < 10; i++) {
    b.tri(base, rim(i), rim(i + 1), HULL);
    b.tri(base, rim(i + 1), rim(i), HULL_DIM);
  }
  strut(b, base, [base[0] + n.x * r * 0.9, base[1] + n.y * r * 0.9, base[2] + n.z * r * 0.9], 0.04);
}

function windows(b: Builder, from: V3, step: V3, count: number, size: V3) {
  for (let i = 0; i < count; i++) {
    const c = plus(from, step, i);
    b.box(plus(c, size, -0.5), plus(c, size, 0.5), WINDOW, -1.1, 0);
  }
}

export function buildExterior() {
  const b = new Builder();
  module(b, { axis: 2, center: [0, 1.15, 0], from: 4.2, to: 8.4, r: 1.7, sides: 8, col: HULL, bands: [6.3] });
  const collar = collarParts();
  b.add(collar);
  collar.dispose();
  module(b, { axis: 2, center: [0, 1.35, 0], from: -13.2, to: 4.2, r: 1.8, sides: 8, col: HULL, caps: [0, 0.4], bands: [-9, -4, 1] });
  module(b, { axis: 0, center: [0, 1.15, -10.75], from: -8.6, to: -1.6, r: 1.35, sides: 8, col: FOIL, caps: [0.6, 0] });
  module(b, { axis: 1, center: [0, 0, -20], from: -0.6, to: 5, r: 7.2, sides: 10, col: HULL, caps: [1.4, 1.6], bands: [2.2] });
  module(b, { axis: 0, center: [0, 3.8, -20], from: -19, to: -8.2, r: 4.4, sides: 10, col: HULL_DIM, caps: [1.4, 0], bands: [-15.5, -11.8] });
  module(b, { axis: 0, center: [0, 1.4, -20], from: -8.4, to: -6.6, r: 1.2, sides: 8, col: BAND });
  module(b, { axis: 0, center: [0, 3.5, -20], from: 8.4, to: 24.5, r: 5, sides: 10, col: HULL, caps: [0, 1.5], bands: [12.5, 16.5, 20.5] });
  module(b, { axis: 0, center: [0, 1.4, -20], from: 6.6, to: 8.6, r: 1.2, sides: 8, col: BAND });
  module(b, { axis: 2, center: [0, 1.8, 0], from: -37.4, to: -26.6, r: 3.8, sides: 10, col: HULL, caps: [1.6, 0], bands: [-33.2, -29.8] });
  module(b, { axis: 2, center: [0, 1.8, 0], from: -39.1, to: -38.9, r: 1.6, sides: 10, col: GLASS });
  module(b, { axis: 1, center: [0, 0, -20], from: 6.4, to: TRUSS_Y, r: 0.55, sides: 6, col: BAND });
  module(b, { axis: 1, center: [-13.6, 0, -20], from: 8, to: TRUSS_Y, r: 0.4, sides: 6, col: BAND });
  module(b, { axis: 1, center: [16.5, 0, -20], from: 8.3, to: TRUSS_Y, r: 0.4, sides: 6, col: BAND });
  truss(b);
  for (const s of [-1, 1]) {
    for (const x of [29.5, 33.2]) {
      wing(b, s * x, 1);
      wing(b, s * x, -1);
    }
    radiators(b, s * 9.5, s * 13.5);
    radiators(b, s * 18, s * 22);
  }
  dish(b, [-21.4, 3.8, -20], [-0.7, 0.55, 0.45], 2.1);
  strut(b, [-20.4, 3.8, -20], [-21.4, 3.8, -20], 0.12);
  b.box([-0.45, 2.75, 5.4], [0.45, 2.95, 7.6], color("#ffcf3f"));
  windows(b, [1.78, 1.8, 2.6], [0, 0, -2.6], 6, [0.06, 0.32, 0.5]);
  windows(b, [24.5, 4.2, -21.4], [0, 0, 1.4], 3, [0.08, 0.45, 0.6]);
  windows(b, [-8.7, 1.4, -10.75], [0, 0, 0], 1, [0.08, 0.5, 0.5]);
  windows(b, [0, 5.1, -18], [-2, 0, 0], 3, [0.5, 0.08, 0.5]);
  return baked(b);
}

export const COLLAR = { y: 1.15, inner: 8.4, outer: 8.7, r: 1.45 };

function collarParts() {
  const { y, inner, outer, r } = COLLAR;
  const mid = (inner + outer) / 2;
  const half = (outer - inner) / 2;
  const spin = (profile: [number, number][], c: THREE.Color, jitter = 0.05) => part(lathe(profile, 8, Math.PI / 8), tone(c), { at: [0, y, mid], rot: [Math.PI / 2, 0, 0], jitter });
  const sides = (out: (d: number) => [number, number][]) => [...out(-1).reverse(), ...out(1)];
  const parts = [
    spin(sides((d) => [[r, d * (half - 0.04)], [r - 0.04, d * half], [1.0, d * half]]), HATCH, 0.06),
    spin(sides((d) => [[1.0, d * half], [0.98, d * (half + 0.06)], [0.88, d * (half + 0.06)], [0.85, d * (half + 0.02)]]), BAND, 0.08),
    spin(sides((d) => [[0.85, d * (half + 0.02)], [0.8, d * (half - 0.02)], [0.45, d * (half + 0.01)], [0, d * (half + 0.02)]]), HULL_DIM, 0.07),
  ];
  for (const d of [-1, 1]) {
    const z = mid + d * half;
    parts.push(part(chamferBox(0.05, 1.48, 0.05, 0.012), tone(RIM), { at: [0, y, z + d * 0.01], jitter: 0.03 }));
    for (const x of [-0.2, 0.2]) parts.push(part(chamferBox(0.06, 0.34, 0.07, 0.02), tone(FOIL), { at: [x, y, z + d * 0.04], jitter: 0.04 }));
    for (let i = 0; i < 8; i++) {
      const t = ((i + 0.5) / 8) * Math.PI * 2;
      parts.push(part(rod(0.035, 0.05, 6, 0.012), tone(RIM), { at: [Math.cos(t) * 0.93, y + Math.sin(t) * 0.93, z + d * 0.075], rot: [Math.PI / 2, 0, 0], jitter: 0.04 }));
    }
  }
  return assemble(parts);
}

const POD_AXIS: V3 = [0, 1.2, -33];
const POD_FACE = 1.6 * Math.cos(Math.PI / 8);

export function podHull() {
  const b = new Builder();
  module(b, { axis: 0, center: POD_AXIS, from: -9, to: -4.6, r: 1.6, sides: 8, col: POD, caps: [0.9, 0] });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.positions, 3));
  return g;
}

const tone = (c: THREE.Color, k = 1): RGB => [c.r * k, c.g * k, c.b * k];

function podParts() {
  const axis = { rot: [0, 0, -Math.PI / 2] as [number, number, number], at: POD_AXIS };
  const spin = (profile: [number, number][], c: THREE.Color, jitter = 0.05) => part(lathe(profile, 8, Math.PI / 8), tone(c), { ...axis, jitter });
  const onFace = (t: number, x: number, lift: number): [number, number, number] => [x, POD_AXIS[1] + Math.cos(t) * (POD_FACE + lift), POD_AXIS[2] + Math.sin(t) * (POD_FACE + lift)];
  const parts = [
    spin([[0, -9.93], [0.6, -9.93], [0.74, -9.87], [0.8, -9.8]], BAND),
    spin([[0.8, -9.8], [1.45, -9.1], [1.6, -8.95], [1.6, -4.95], [1.52, -4.88]], POD, 0.06),
    spin([[1.52, -4.88], [1.34, -4.88], [1.34, -4.62], [1.2, -4.6], [0, -4.6]], HATCH),
    part(rod(0.09, 0.06, 8), tone(GLASS), { at: [-9.94, POD_AXIS[1], POD_AXIS[2]], rot: [0, 0, Math.PI / 2] }),
  ];
  const glass: THREE.BufferGeometry[] = [];
  for (const x of [-8.2, -5.5]) parts.push(spin([[1.6, x - 0.07], [1.625, x - 0.05], [1.625, x + 0.05], [1.6, x + 0.07]], BAND));
  for (const side of [-1, 1]) {
    const t = side * (Math.PI / 2);
    for (const [x, w] of [[-7.89, 1.0], [-6.65, 0.9]] as [number, number][]) {
      parts.push(part(chamferBox(w, 0.05, 0.66, 0.015), tone(RIM), { at: onFace(t, x, 0.01), rot: [t, 0, 0], jitter: 0.03 }));
      glass.push(part(chamferBox(w - 0.12, 0.02, 0.54, 0.006), tone(WINDOW), { at: onFace(t, x, 0.035), rot: [t, 0, 0], jitter: 0.02 }));
    }
  }
  for (const t of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
    parts.push(part(chamferBox(0.26, 0.1, 0.26, 0.025), tone(HULL_DIM), { at: onFace(t, -8.7, 0.045), rot: [t, 0, 0] }));
    parts.push(part(rod(0.03, 0.09, 6, 0, 0.055), tone(RIM), { at: onFace(t, -8.7, 0.13), rot: [t, 0, 0] }));
    for (const dx of [-1, 1]) parts.push(part(rod(0.025, 0.08, 6, 0, 0.045), tone(RIM), { at: onFace(t, -8.7 + dx * 0.16, 0.045), rot: [t, 0, (-dx * Math.PI) / 2] }));
  }
  for (const z of [-0.42, 0.42]) {
    parts.push(part(rod(0.025, 3.3, 6), tone(FOIL), { at: [-6.9, POD_AXIS[1] + POD_FACE + 0.14, POD_AXIS[2] + z], rot: [0, 0, Math.PI / 2] }));
    for (const x of [-8.4, -6.9, -5.4]) parts.push(part(rod(0.018, 0.14, 6, 0), tone(BAND), { at: [x, POD_AXIS[1] + POD_FACE + 0.07, POD_AXIS[2] + z] }));
  }
  parts.push(part(rod(0.012, 0.55, 4, 0, 0.006), tone(BAND), { at: [-9.0, POD_AXIS[1] + POD_FACE * 0.9 + 0.27, POD_AXIS[2] - 0.6] }));
  return { body: assemble(parts), glass: assemble(glass) };
}

export function buildExteriorPod() {
  const b = new Builder();
  const { body, glass } = podParts();
  b.add(body);
  b.add(glass, -0.9);
  body.dispose();
  glass.dispose();
  return baked(b);
}

function baked(b: Builder) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.positions, 3));
  g.setAttribute("color", new THREE.BufferAttribute(b.bake(sunBake(1.0, "#6b7398", "#262b48"), false), 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

const chase = Array.from({ length: 8 }, (_, i) => ({ pos: [-21 + i * 6, TRUSS_Y + TRUSS_HALF + 0.15, TRUSS_Z + TRUSS_HALF] as V3, color: "#ffb347", phase: i / 8, size: 0.16 }));

export const BEACONS: { pos: V3; color: string; phase: number; size: number }[] = [
  ...[-1, 1].flatMap((dir) => [
    { pos: [-36.3, TRUSS_Y + dir * 14.4, TRUSS_Z + 1.25] as V3, color: "#ff4d6d", phase: 0, size: 0.4 },
    { pos: [36.3, TRUSS_Y + dir * 14.4, TRUSS_Z - 1.25] as V3, color: "#7fe283", phase: 0.5, size: 0.4 },
  ]),
  { pos: [0, 7.4, -20], color: "#ffffff", phase: 0.3, size: 0.3 },
  { pos: [0, 3.9, -39.4], color: "#ffffff", phase: 0.8, size: 0.3 },
  { pos: [0, 3.0, 8.8], color: "#ffcf3f", phase: 0.75, size: 0.22 },
  ...chase,
];

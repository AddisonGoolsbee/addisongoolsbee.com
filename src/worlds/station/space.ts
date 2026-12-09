import * as THREE from "three";
import { Builder, color, hash, type Bake } from "./geo";
import type { V3 } from "./layout";

export const MOON_CENTER: V3 = [0, -700, -400];
export const MOON_RADIUS = 360;
export const SUN_DIR: V3 = [0.62, 0.48, 0.62];

const sunBake = (power: number, sky: string, ground: string): Bake => ({
  lamps: [{ pos: [SUN_DIR[0] * 1e5, SUN_DIR[1] * 1e5, SUN_DIR[2] * 1e5], color: color("#fff3dc"), power, range: 1e7 }],
  sky: color(sky),
  ground: color(ground),
});

function craterField(seed: number) {
  const out: { d: THREE.Vector3; r: number; depth: number }[] = [];
  for (let i = 0; i < 60; i++) {
    const u = hash(i, seed) * 2 - 1;
    const t = hash(i, seed + 1) * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const r = 0.05 + hash(i, seed + 2) ** 2.4 * 0.22;
    out.push({ d: new THREE.Vector3(s * Math.cos(t), u, s * Math.sin(t)), r, depth: 0.04 + hash(i, seed + 3) * 0.05 });
  }
  return out;
}

export function buildMoon() {
  const ico = new THREE.IcosahedronGeometry(1, 4).toNonIndexed();
  const pos = ico.getAttribute("position");
  const craters = craterField(7);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let h = 1 + (hash(Math.round(v.x * 40), Math.round(v.y * 40), Math.round(v.z * 40)) - 0.5) * 0.012;
    for (const c of craters) {
      const a = v.angleTo(c.d) / c.r;
      if (a < 1.35) h += a < 1 ? -c.depth * (1 - a * a) : c.depth * 0.35 * Math.sin(((a - 1) / 0.35) * Math.PI);
    }
    v.multiplyScalar(h * MOON_RADIUS);
    pos.setXYZ(i, v.x + MOON_CENTER[0], v.y + MOON_CENTER[1], v.z + MOON_CENTER[2]);
  }
  const b = new Builder();
  const p = pos.array as Float32Array;
  b.positions = Array.from(p);
  const moon = color("#fff1c9");
  const lowland = color("#d9ccae");
  for (let f = 0; f < pos.count / 3; f++) {
    let r = 0;
    for (let k = 0; k < 3; k++) {
      const o = (f * 3 + k) * 3;
      r += Math.hypot(p[o] - MOON_CENTER[0], p[o + 1] - MOON_CENTER[1], p[o + 2] - MOON_CENTER[2]) / 3;
    }
    const tone = (r < MOON_RADIUS * 0.995 ? lowland : moon).clone().multiplyScalar(0.92 + 0.12 * hash(f));
    for (let k = 0; k < 3; k++) b.colors.push(tone.r, tone.g, tone.b);
    b.glows.push(0);
  }
  ico.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.positions, 3));
  g.setAttribute("color", new THREE.BufferAttribute(b.bake(sunBake(1.05, "#5a5f86", "#1c1f3a"), false), 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export function buildStars() {
  const n = 1400;
  const positions = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const tints = [color("#e8edff"), color("#fff1c9"), color("#a8f0dd"), color("#ffcf3f")];
  for (let i = 0; i < n; i++) {
    const u = hash(i, 11) * 2 - 1;
    const t = hash(i, 12) * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const r = 1500;
    positions.set([s * Math.cos(t) * r, u * r, s * Math.sin(t) * r], i * 3);
    const tint = tints[hash(i, 13) < 0.8 ? 0 : Math.floor(hash(i, 14) * 4)];
    const k = 0.35 + hash(i, 15) ** 3 * 0.65;
    colors.set([tint.r * k, tint.g * k, tint.b * k], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
  points.renderOrder = -2;
  return points;
}

const HULL = color("#e9e6dd");
const HULL_DIM = color("#b9bdc9");
const PANEL = color("#1d2c5c");
const PANEL_HI = color("#3b5aa8");
const GOLD = color("#ffcf3f");

function hullBox(b: Builder, min: V3, max: V3, col = HULL) {
  b.box(min, max, col, 0, 0.08);
}

function solarWing(b: Builder, x0: number, x1: number, z: number) {
  const dir = Math.sign(x1 - x0);
  b.box([Math.min(x0, x1), 1.25, z - 0.08], [Math.max(x0, x1), 1.45, z + 0.08], HULL_DIM);
  const cells = 8;
  const len = Math.abs(x1 - x0) - 1;
  for (let i = 0; i < cells; i++) {
    const a = x0 + dir * (1 + (i * len) / cells);
    const bb = x0 + dir * (1 + ((i + 0.92) * len) / cells);
    const lo = Math.min(a, bb);
    const hi = Math.max(a, bb);
    for (const side of [-1, 1]) {
      const z0 = z + side * 0.25;
      const z1 = z + side * 2.4;
      b.box([lo, 1.31, Math.min(z0, z1)], [hi, 1.39, Math.max(z0, z1)], i % 3 === 1 ? PANEL_HI : PANEL, -0.05, 0.1);
    }
  }
}

export function buildExterior() {
  const b = new Builder();
  hullBox(b, [-1.8, -0.35, -0.1], [1.8, 3.15, 5.2]);
  hullBox(b, [-1.6, -0.35, -14], [1.6, 3.05, -0.1], HULL_DIM);
  hullBox(b, [-6.3, -0.35, -26.3], [6.3, 4.85, -13.7]);
  hullBox(b, [-17.75, -0.35, -24.35], [-9.4, 8.35, -15.65], HULL_DIM);
  hullBox(b, [-9.4, -0.35, -21.5], [-6.3, 2.95, -18.5]);
  hullBox(b, [9.4, -1.35, -28.35], [23.35, 8.35, -11.65]);
  hullBox(b, [6.3, -0.35, -21.7], [9.4, 2.95, -18.3]);
  hullBox(b, [-1.5, -0.35, -29], [1.5, 2.95, -26.3]);
  hullBox(b, [-6.35, -0.35, -37.3], [6.35, 3.95, -29]);
  const glass = color("#0e1838");
  b.quad([-4.5, 0.8, -37.32], [-4.5, 3.2, -37.32], [4.5, 3.2, -37.32], [4.5, 0.8, -37.32], glass, -0.25);
  b.quad([-3, -0.37, -35], [3, -0.37, -35], [3, -0.37, -31], [-3, -0.37, -31], glass, -0.25);
  hullBox(b, [-8.9, -0.3, -34.3], [-6, 2.7, -31.7], color("#ff4d6d"));
  b.tube([0, 1.35, 5.2], [0, 1.35, 8.6], 1.25, 10, color("#2fc6b3"));
  b.disc([0, 1.35, 8.6], [0, 0, 1], 1.25, 10, color("#1d9a8f"));
  b.box([-0.5, 2.6, 6.2], [0.5, 2.9, 7.6], GOLD);
  solarWing(b, -1.6, -26, -7);
  solarWing(b, 1.6, 26, -7);
  for (let i = 0; i < 5; i++) b.box([-3.5 + i * 1.75, 4.85, -24.5], [-3.1 + i * 1.75, 6.6, -15.5], HULL_DIM);
  b.tube([16, 8.35, -20], [16, 11, -20], 0.12, 6, HULL_DIM);
  for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * Math.PI * 2;
    const a1 = ((i + 1) / 10) * Math.PI * 2;
    b.tri([16, 11.4, -20], [16 + Math.cos(a0) * 2.4, 12.4, -20 + Math.sin(a0) * 2.4], [16 + Math.cos(a1) * 2.4, 12.4, -20 + Math.sin(a1) * 2.4], HULL);
    b.tri([16, 11.4, -20], [16 + Math.cos(a1) * 2.4, 12.4, -20 + Math.sin(a1) * 2.4], [16 + Math.cos(a0) * 2.4, 12.4, -20 + Math.sin(a0) * 2.4], HULL_DIM);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.positions, 3));
  g.setAttribute("color", new THREE.BufferAttribute(b.bake(sunBake(1.0, "#6b7398", "#262b48"), false), 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export const BEACONS: { pos: V3; color: string; phase: number }[] = [
  { pos: [-26, 1.6, -7], color: "#ff4d6d", phase: 0 },
  { pos: [26, 1.6, -7], color: "#7fe283", phase: 0.5 },
  { pos: [16, 12.6, -20], color: "#ffcf3f", phase: 0.25 },
  { pos: [0, 3.3, 7.9], color: "#ffcf3f", phase: 0.75 },
];

export const SCOPE_LAYER = 1;

export function buildScopeField(center: THREE.Vector3, gap: THREE.Vector3) {
  const n = 1600;
  const positions: number[] = [];
  const colors: number[] = [];
  const ref = Math.abs(gap.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = ref.clone().cross(gap).normalize();
  const v = gap.clone().cross(u).normalize();
  const add = (a: number, b: number, k: number, tint: THREE.Color) => {
    const d = gap.clone().addScaledVector(u, a).addScaledVector(v, b).normalize().multiplyScalar(800).add(center);
    positions.push(d.x, d.y, d.z);
    colors.push(tint.r * k, tint.g * k, tint.b * k);
  };
  const white = color("#e8edff");
  const warm = color("#fff1c9");
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt(hash(i, 21)) * 0.32;
    const t = hash(i, 22) * Math.PI * 2;
    const a = Math.cos(t) * r;
    const b = Math.sin(t) * r;
    if (Math.hypot(a, b) < 0.035) continue;
    add(a, b, 0.55 + hash(i, 23) ** 2 * 0.45, hash(i, 24) < 0.8 ? white : warm);
  }
  const field = points(positions, colors, 2.5);
  positions.length = colors.length = 0;
  add(0.07, 0.012, 1, warm);
  add(0.085, -0.006, 1, warm);
  const group = new THREE.Group();
  group.add(field, points(positions, colors, 6));
  group.traverse((o) => o.layers.set(SCOPE_LAYER));
  return group;
}

function points(positions: number[], colors: number[], size: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
}

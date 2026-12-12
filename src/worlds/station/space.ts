import * as THREE from "three";
import { color, hash, type Bake } from "./geo";
import type { V3 } from "./layout";

export const SUN_DIR: V3 = [0.62, 0.48, 0.62];

export const sunBake = (power: number, sky: string, ground: string): Bake => ({
  lamps: [{ pos: [SUN_DIR[0] * 1e5, SUN_DIR[1] * 1e5, SUN_DIR[2] * 1e5], color: color("#fff3dc"), power, range: 1e7 }],
  sky: color(sky),
  ground: color(ground),
});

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

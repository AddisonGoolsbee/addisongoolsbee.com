import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Object3D, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { part, type Place } from "../../../../engine/style/shapes";
import { rgb, type PaletteName } from "../../../../palette";
import type { Mesh as HomeMesh } from "../../../moon/mesh";

export interface Skin {
  id: string;
  name: string;
  ball(index: number, seed: number): Object3D;
}

export type RGB = [number, number, number];
export type Tint = PaletteName | RGB;
export type P3 = [number, number, number];

export const tone = (t: Tint): RGB => (typeof t === "string" ? rgb(t) : t);

export const mix = (a: Tint, b: Tint, k: number): RGB => {
  const x = tone(a);
  const y = tone(b);
  return [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k];
};

export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;

export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const BUDGET = 1500;

export class Build {
  private parts: BufferGeometry[] = [];

  add(geometry: BufferGeometry, t: Tint, o: Place & { outline?: boolean } = {}) {
    const g = part(geometry, tone(t), { jitter: 0.05, ...o });
    const n = g.getAttribute("position").count;
    g.setAttribute("hull", new BufferAttribute(o.outline === false ? new Float32Array(n * 3) : smoothNormals(g), 3));
    this.parts.push(g);
    return this;
  }

  home(mesh: HomeMesh, transform?: Matrix4) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(mesh.positions.slice(), 3));
    g.setAttribute("normal", new BufferAttribute(mesh.normals.slice(), 3));
    g.setAttribute("color", new BufferAttribute(mesh.colors.slice(), 3));
    g.setAttribute("hull", new BufferAttribute(mesh.hull.slice(), 3));
    if (transform) {
      const hull = g.getAttribute("hull") as BufferAttribute;
      const scale = new Vector3().setFromMatrixScale(transform);
      hull.applyMatrix4(new Matrix4().extractRotation(transform));
      g.applyMatrix4(transform);
      if (Math.abs(scale.x - scale.y) > 1e-6 || Math.abs(scale.y - scale.z) > 1e-6) g.computeVertexNormals();
    }
    this.parts.push(g);
    return this;
  }

  geometry() {
    const merged = mergeGeometries(this.parts, false);
    if (!merged) throw new Error("Build: parts have different attributes");
    for (const p of this.parts) p.dispose();
    const color = merged.getAttribute("color").array as Float32Array;
    for (let i = 0; i < color.length; i++) color[i] = Math.min(1, Math.max(0, color[i]));
    merged.computeBoundingSphere();
    return merged;
  }
}

function smoothNormals(g: BufferGeometry) {
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const sums = new Map<string, Vector3[]>();
  const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const list = sums.get(k) ?? [];
    const n = new Vector3(nor.getX(i), nor.getY(i), nor.getZ(i));
    if (!list.some((m) => m.dot(n) > 0.999)) list.push(n);
    sums.set(k, list);
  }
  const hull = new Float32Array(pos.count * 3);
  const done = new Map<string, Vector3>();
  for (const [k, list] of sums) done.set(k, list.reduce((a, b) => a.add(b), new Vector3()).normalize());
  for (let i = 0; i < pos.count; i++) hull.set(done.get(key(i))!.toArray(), i * 3);
  return hull;
}

export const convex = (points: P3[]) => new ConvexGeometry(points.map((p) => new Vector3(...p)));

export function slab(points: P3[], thickness = 0.04) {
  const a = new Vector3(...points[0]);
  const b = new Vector3(...points[1]);
  const c = new Vector3(...points[2]);
  const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize().multiplyScalar(thickness / 2);
  const out: P3[] = [];
  for (const p of points) {
    const v = new Vector3(...p);
    out.push(v.clone().add(n).toArray() as P3, v.clone().sub(n).toArray() as P3);
  }
  return convex(out);
}

export function shell(tris: P3[][], inside: P3 = [0, 0, 0]) {
  const pos: number[] = [];
  const o = new Vector3(...inside);
  for (const t of tris) {
    const [a, b, c] = t.map((p) => new Vector3(...p));
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const out = a.clone().add(b).add(c).divideScalar(3).sub(o);
    pos.push(...a.toArray(), ...(n.dot(out) < 0 ? [c, b] : [b, c]).flatMap((v) => v.toArray()));
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

export function decal(points: P3[], normal: Vector3, lift = 0.012) {
  const pos: number[] = [];
  const o = normal.clone().normalize().multiplyScalar(lift);
  const p = points.map((q) => new Vector3(...q).add(o));
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[0], p[i], p[i + 1]];
    const flip = b.clone().sub(a).cross(c.clone().sub(a)).dot(normal) < 0;
    pos.push(...a.toArray(), ...(flip ? c : b).toArray(), ...(flip ? b : c).toArray());
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

const cache = new Map<string, BufferGeometry>();

export function cached(key: string, build: () => BufferGeometry) {
  let g = cache.get(key);
  if (!g) {
    g = build();
    cache.set(key, g);
  }
  return g;
}

let flat: MeshBasicMaterial | null = null;

export const material = () => (flat ??= new MeshBasicMaterial({ vertexColors: true }));

export function ballOf(seed: number, geometry: BufferGeometry, hint: { spin?: { axis: P3; speed: number } } = {}) {
  const mesh = new Mesh(geometry, material());
  const tilt = new Group();
  tilt.rotation.set((hash(seed * 1.7 + 0.3) - 0.5) * 0.7, hash(seed * 2.9 + 1.1) * Math.PI * 2, (hash(seed * 4.3 + 2.7) - 0.5) * 0.7);
  tilt.add(mesh);
  const root = new Group();
  root.add(tilt);
  if (hint.spin) root.userData.spin = hint.spin;
  return root;
}

export function fit(g: BufferGeometry, radius = 0.95, centre = false) {
  if (centre) {
    g.computeBoundingBox();
    const c = g.boundingBox!.getCenter(new Vector3());
    g.translate(-c.x, -c.y, -c.z);
  }
  const pos = g.getAttribute("position");
  let r = 0;
  for (let i = 0; i < pos.count; i++) r = Math.max(r, Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i)));
  g.scale(radius / r, radius / r, radius / r);
  g.computeBoundingSphere();
  return g;
}

export const triangles = (root: Object3D) => {
  let n = 0;
  root.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) n += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute("position").count) / 3;
  });
  return n;
};

export const radiusOf = (root: Object3D) => {
  let r = 0;
  const v = new Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) r = Math.max(r, v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).length());
  });
  return r;
};

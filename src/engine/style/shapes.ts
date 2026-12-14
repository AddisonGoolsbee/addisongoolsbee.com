import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Euler, LatheGeometry, Matrix4, Quaternion, TorusGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { color } from "./index";

export type RGB = [number, number, number];

export function rgb(name: string): RGB {
  const c = color(name);
  return [c.r, c.g, c.b];
}

const flat = (g: BufferGeometry) => {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  for (const name of Object.keys(out.attributes)) if (name !== "position") out.deleteAttribute(name);
  out.computeVertexNormals();
  return out;
};

function solid(g: BufferGeometry) {
  const pos = g.getAttribute("position");
  const keep: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let f = 0; f < pos.count / 3; f++) {
    a.fromBufferAttribute(pos, f * 3);
    b.fromBufferAttribute(pos, f * 3 + 1);
    c.fromBufferAttribute(pos, f * 3 + 2);
    if (b.clone().sub(a).cross(c.clone().sub(a)).lengthSq() > 1e-14) for (let k = 0; k < 3; k++) keep.push(pos.getX(f * 3 + k), pos.getY(f * 3 + k), pos.getZ(f * 3 + k));
  }
  const out = new BufferGeometry();
  out.setAttribute("position", new BufferAttribute(new Float32Array(keep), 3));
  g.dispose();
  out.computeVertexNormals();
  return out;
}

export function lathe(profile: [number, number][], segments: number, phase = 0) {
  return solid(flat(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments, phase)));
}

export function chamferBox(w: number, h: number, d: number, c = Math.min(w, h, d) * 0.12) {
  const x = w / 2;
  const y = h / 2;
  const z = d / 2;
  const k = Math.min(c, x * 0.95, y * 0.95, z * 0.95);
  if (k <= 0) return flat(new BoxGeometry(w, h, d));
  const pos: number[] = [];
  const quad = (a: number[], b: number[], cc: number[], dd: number[]) => pos.push(...a, ...b, ...cc, ...a, ...cc, ...dd);
  const tri = (a: number[], b: number[], cc: number[]) => pos.push(...a, ...b, ...cc);
  const corner = (sx: number, sy: number, sz: number) => ({
    x: [sx * x, sy * (y - k), sz * (z - k)],
    y: [sx * (x - k), sy * y, sz * (z - k)],
    z: [sx * (x - k), sy * (y - k), sz * z],
  });
  const C = (sx: number, sy: number, sz: number) => corner(sx, sy, sz);
  const s = [-1, 1];
  const wind = (a: number[], b: number[], cc: number[], dd: number[], n: Vector3) => {
    const e1 = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const e2 = new Vector3(cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]);
    if (e1.cross(e2).dot(n) >= 0) quad(a, b, cc, dd);
    else quad(a, dd, cc, b);
  };
  const wind3 = (a: number[], b: number[], cc: number[], n: Vector3) => {
    const e1 = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const e2 = new Vector3(cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]);
    if (e1.cross(e2).dot(n) >= 0) tri(a, b, cc);
    else tri(a, cc, b);
  };
  for (const sx of s) wind(C(sx, -1, -1).x, C(sx, 1, -1).x, C(sx, 1, 1).x, C(sx, -1, 1).x, new Vector3(sx, 0, 0));
  for (const sy of s) wind(C(-1, sy, -1).y, C(1, sy, -1).y, C(1, sy, 1).y, C(-1, sy, 1).y, new Vector3(0, sy, 0));
  for (const sz of s) wind(C(-1, -1, sz).z, C(1, -1, sz).z, C(1, 1, sz).z, C(-1, 1, sz).z, new Vector3(0, 0, sz));
  for (const sx of s)
    for (const sy of s) {
      wind(C(sx, sy, -1).x, C(sx, sy, 1).x, C(sx, sy, 1).y, C(sx, sy, -1).y, new Vector3(sx, sy, 0));
    }
  for (const sx of s)
    for (const sz of s) {
      wind(C(sx, -1, sz).x, C(sx, 1, sz).x, C(sx, 1, sz).z, C(sx, -1, sz).z, new Vector3(sx, 0, sz));
    }
  for (const sy of s)
    for (const sz of s) {
      wind(C(-1, sy, sz).y, C(1, sy, sz).y, C(1, sy, sz).z, C(-1, sy, sz).z, new Vector3(0, sy, sz));
    }
  for (const sx of s) for (const sy of s) for (const sz of s) wind3(C(sx, sy, sz).x, C(sx, sy, sz).y, C(sx, sy, sz).z, new Vector3(sx, sy, sz));
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

export function rod(r: number, length: number, segments = 8, c = Math.min(r * 0.35, length * 0.2), rTop = r) {
  return lathe(
    [
      [0, -length / 2],
      [r - c, -length / 2],
      [r, -length / 2 + c],
      [rTop, length / 2 - c],
      [rTop - c, length / 2],
      [0, length / 2],
    ],
    segments,
    Math.PI / segments,
  );
}

export function ring(radius: number, tube: number, radial = 6, tubular = 24, arc = Math.PI * 2) {
  return flat(new TorusGeometry(radius, tube, radial, tubular, arc));
}

export function tube(points: Vector3[], radius: number, tubular = 24, radial = 6, closed = false) {
  return flat(new TubeGeometry(new CatmullRomCurve3(points, closed), tubular, radius, radial, closed));
}

export function beam(from: Vector3, to: Vector3, w: number, d = w, c?: number) {
  const len = from.distanceTo(to);
  const g = chamferBox(w, len, d, c);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
  g.applyMatrix4(new Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), q, new Vector3(1, 1, 1)));
  return g;
}

export function strut(from: Vector3, to: Vector3, r: number, segments = 6) {
  const len = from.distanceTo(to);
  const g = rod(r, len, segments);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
  g.applyMatrix4(new Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), q, new Vector3(1, 1, 1)));
  return g;
}

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export interface Place {
  at?: [number, number, number] | Vector3;
  rot?: [number, number, number] | Euler;
  scale?: number | [number, number, number];
  jitter?: number;
  seed?: number;
}

export function part(geometry: BufferGeometry, tint: RGB, o: Place = {}) {
  const g = solid(flat(geometry));
  const at = o.at instanceof Vector3 ? o.at : new Vector3(...(o.at ?? [0, 0, 0]));
  const rot = o.rot instanceof Euler ? o.rot : new Euler(...(o.rot ?? [0, 0, 0]));
  const sc = typeof o.scale === "number" ? new Vector3(o.scale, o.scale, o.scale) : new Vector3(...(o.scale ?? [1, 1, 1]));
  g.applyMatrix4(new Matrix4().compose(at, new Quaternion().setFromEuler(rot), sc));
  g.computeVertexNormals();
  const n = g.getAttribute("position").count;
  const colors = new Float32Array(n * 3);
  const j = o.jitter ?? 0.05;
  const seed = o.seed ?? 0;
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  for (let f = 0; f < n / 3; f++) {
    const i = f * 3;
    const nx = nor.getX(i);
    const ny = nor.getY(i);
    const nz = nor.getZ(i);
    const plane = Math.round((nx * pos.getX(i) + ny * pos.getY(i) + nz * pos.getZ(i)) * 200);
    const k = 1 - j + 2 * j * hash(Math.round(nx * 50) * 7.3 + Math.round(ny * 50) * 3.1 + Math.round(nz * 50) * 1.7 + plane * 0.37 + seed * 13.1);
    for (let v = 0; v < 3; v++) colors.set([tint[0] * k, tint[1] * k, tint[2] * k], (f * 3 + v) * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  return g;
}

export function assemble(parts: BufferGeometry[]) {
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error("assemble: parts have different attributes");
  for (const p of parts) p.dispose();
  return merged;
}

export function around(count: number, fn: (angle: number, i: number) => BufferGeometry | BufferGeometry[], phase = 0) {
  const out: BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const r = fn(phase + (i / count) * Math.PI * 2, i);
    out.push(...(Array.isArray(r) ? r : [r]));
  }
  return out;
}

export const triangles = (g: BufferGeometry) => (g.index ? g.index.count : g.getAttribute("position").count) / 3;

export function placed(g: BufferGeometry, at: [number, number, number] | Vector3, rot: [number, number, number] = [0, 0, 0]) {
  const p = at instanceof Vector3 ? at : new Vector3(...at);
  return g.clone().applyMatrix4(new Matrix4().compose(p, new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(1, 1, 1)));
}

export function box(w: number, h: number, d: number) {
  return chamferBox(w, h, d, 0);
}

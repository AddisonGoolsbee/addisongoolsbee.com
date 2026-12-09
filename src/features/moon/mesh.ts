import { rgb } from "../../palette";

export interface Mesh {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  hull: Float32Array;
  count: number;
}

export type V = [number, number, number];

export const norm = (v: V): V => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};

export const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

function icosphere(detail: number): V[][] {
  const t = (1 + Math.sqrt(5)) / 2;
  const v: V[] = (
    [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ] as V[]
  ).map(norm);
  let faces: V[][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ].map((f) => f.map((i) => v[i]));
  for (let d = 0; d < detail; d++) {
    const next: V[][] = [];
    for (const [a, b, c] of faces) {
      const ab = norm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
      const bc = norm([b[0] + c[0], b[1] + c[1], b[2] + c[2]]);
      const ca = norm([c[0] + a[0], c[1] + a[1], c[2] + a[2]]);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  return faces;
}

export interface Crater {
  dir: V;
  size: number;
}

export function buildRock(opts: {
  detail: number;
  bumps: number;
  craters: Crater[];
  base: V;
  floor: V;
  paint?: (dir: V, crater: boolean) => V;
}): Mesh {
  const faces = icosphere(opts.detail);
  const radius = (p: V) => {
    let r = 1 + opts.bumps * (hash(...p.map((c) => Math.round(c * 1e4) / 1e4) as V) - 0.5);
    for (const c of opts.craters) {
      const d = Math.acos(Math.min(1, p[0] * c.dir[0] + p[1] * c.dir[1] + p[2] * c.dir[2])) / c.size;
      if (d < 1) r -= 0.07 * c.size * (1 - d * d);
      else if (d < 1.35) r += 0.03 * c.size * Math.sin(((d - 1) / 0.35) * Math.PI);
    }
    return r;
  };
  const n = faces.length * 3;
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  faces.forEach((face, f) => {
    const p = face.map((v) => {
      const r = radius(v);
      return [v[0] * r, v[1] * r, v[2] * r] as V;
    });
    const u: V = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const w: V = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    let nn = norm([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
    const c = norm([face[0][0] + face[1][0] + face[2][0], face[0][1] + face[1][1] + face[2][1], face[0][2] + face[1][2] + face[2][2]]);
    if (nn[0] * c[0] + nn[1] * c[1] + nn[2] * c[2] < 0) nn = [-nn[0], -nn[1], -nn[2]];
    const inCrater = opts.craters.some(
      (k) => Math.acos(Math.min(1, c[0] * k.dir[0] + c[1] * k.dir[1] + c[2] * k.dir[2])) < k.size * 0.85,
    );
    const tone = opts.paint ? opts.paint(c, inCrater) : inCrater ? opts.floor : opts.base;
    const jitter = 0.95 + 0.1 * hash(c[0] * 7, c[1] * 7, c[2] * 7);
    for (let k = 0; k < 3; k++) {
      const o = (f * 3 + k) * 3;
      positions.set(p[k], o);
      normals.set(nn, o);
      colors.set([tone[0] * jitter, tone[1] * jitter, tone[2] * jitter], o);
    }
  });
  return { positions, normals, colors, hull: positions, count: n };
}

export const spot = (lat: number, lon: number, size: number): Crater => ({
  dir: [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)],
  size,
});

export const moonMesh = () =>
  buildRock({
    detail: 2,
    bumps: 0.05,
    craters: [spot(0.45, 0.3, 0.5), spot(-0.4, -0.6, 0.38), spot(-0.15, 1.3, 0.42), spot(0.95, -1.4, 0.36), spot(-0.9, 2.4, 0.45), spot(0.2, 2.9, 0.34), spot(0.1, -2.2, 0.4)],
    base: rgb("moon"),
    floor: rgb("paper-dim").map((c) => c * 0.9) as V,
  });

export const moonletMesh = () =>
  buildRock({ detail: 0, bumps: 0.25, craters: [], base: rgb("gold"), floor: rgb("gold") });

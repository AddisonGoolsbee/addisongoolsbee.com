import * as THREE from "three";
import { Builder, color, type Bake, type Lamp, type Opening } from "./geo";
import type { Area, V3 } from "./layout";

export type FaceName = "-x" | "+x" | "-y" | "+y" | "-z" | "+z";

export interface Hole {
  face: FaceName;
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}

export interface RoomSpec {
  area: Area;
  min: V3;
  max: V3;
  holes?: Hole[];
  open?: FaceName[];
  wall?: THREE.Color;
  floor?: THREE.Color;
  ceiling?: THREE.Color;
  tile?: number;
  strips?: boolean;
  faces?: Partial<Record<FaceName, THREE.Color>>;
}

export interface Collider {
  center: V3;
  half: V3;
  yaw: number;
}

export const WALL = color("#dcd8cc");
export const WALL_DIM = color("#b9bcc6");
export const FLOOR = color("#3f4562");
export const CEIL = color("#c8c9cf");
export const TRIM = color("#2fc6b3");
export const HAZARD = color("#ffcf3f");
export const DARK = color("#262b40");

const THICK = 0.3;

interface Frame {
  origin: V3;
  u: V3;
  v: V3;
  n: V3;
  uLen: number;
  vLen: number;
}

function frame(min: V3, max: V3, face: FaceName): Frame {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  switch (face) {
    case "-z":
      return { origin: [x0, y0, z0], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1], uLen: x1 - x0, vLen: y1 - y0 };
    case "+z":
      return { origin: [x1, y0, z1], u: [-1, 0, 0], v: [0, 1, 0], n: [0, 0, -1], uLen: x1 - x0, vLen: y1 - y0 };
    case "-x":
      return { origin: [x0, y0, z1], u: [0, 0, -1], v: [0, 1, 0], n: [1, 0, 0], uLen: z1 - z0, vLen: y1 - y0 };
    case "+x":
      return { origin: [x1, y0, z0], u: [0, 0, 1], v: [0, 1, 0], n: [-1, 0, 0], uLen: z1 - z0, vLen: y1 - y0 };
    case "-y":
      return { origin: [x0, y0, z1], u: [1, 0, 0], v: [0, 0, -1], n: [0, 1, 0], uLen: x1 - x0, vLen: z1 - z0 };
    case "+y":
      return { origin: [x0, y1, z0], u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0], uLen: x1 - x0, vLen: z1 - z0 };
  }
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axisOf = (d: V3) => (d[0] !== 0 ? 0 : d[1] !== 0 ? 1 : 2);

function toOpening(f: Frame, hole: Hole): Opening {
  const tangents = [f.u, f.v];
  const along = tangents.map((t) => axisOf(t));
  const order = [0, 1, 2].filter((i) => i !== axisOf(f.n));
  const range = (t: V3, axis: number) => {
    const r = axis === order[0] ? [hole.a0, hole.a1] : [hole.b0, hole.b1];
    const o = f.origin[axis];
    const s = t[axis];
    const a = (r[0] - o) * s;
    const b = (r[1] - o) * s;
    return [Math.min(a, b), Math.max(a, b)];
  };
  const [u0, u1] = range(f.u, along[0]);
  const [v0, v1] = range(f.v, along[1]);
  return { u0, u1, v0, v1 };
}

function solidRects(uLen: number, vLen: number, openings: Opening[]) {
  const us = [...new Set([0, uLen, ...openings.flatMap((o) => [o.u0, o.u1])])].filter((x) => x >= 0 && x <= uLen).sort((a, b) => a - b);
  const vs = [...new Set([0, vLen, ...openings.flatMap((o) => [o.v0, o.v1])])].filter((x) => x >= 0 && x <= vLen).sort((a, b) => a - b);
  const rects: Opening[] = [];
  for (let j = 0; j < vs.length - 1; j++) {
    let start: number | null = null;
    for (let i = 0; i < us.length - 1; i++) {
      const cu = (us[i] + us[i + 1]) / 2;
      const cv = (vs[j] + vs[j + 1]) / 2;
      const hole = openings.some((o) => cu > o.u0 && cu < o.u1 && cv > o.v0 && cv < o.v1);
      if (!hole && start === null) start = us[i];
      if (hole && start !== null) {
        rects.push({ u0: start, u1: us[i], v0: vs[j], v1: vs[j + 1] });
        start = null;
      }
    }
    if (start !== null) rects.push({ u0: start, u1: uLen, v0: vs[j], v1: vs[j + 1] });
  }
  return rects;
}

function rectCollider(f: Frame, r: Opening): Collider {
  const at = (u: number, v: number, n: number): V3 => [0, 1, 2].map((i) => f.origin[i] + f.u[i] * u + f.v[i] * v - f.n[i] * n) as V3;
  const a = at(r.u0, r.v0, 0);
  const b = at(r.u1, r.v1, THICK);
  return {
    center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    half: [Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, Math.abs(b[2] - a[2]) / 2],
    yaw: 0,
  };
}

function ceilingStrip(b: Builder, min: V3, max: V3) {
  const y = max[1];
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const alongX = max[0] - min[0] > max[2] - min[2];
  const len = (alongX ? max[0] - min[0] : max[2] - min[2]) / 2 - 0.5;
  const [hx, hz] = alongX ? [len, 0.16] : [0.16, len];
  b.box([cx - hx - 0.05, y - 0.08, cz - hz - 0.05], [cx + hx + 0.05, y, cz + hz + 0.05], DARK);
  b.box([cx - hx, y - 0.1, cz - hz], [cx + hx, y - 0.07, cz + hz], color("#e8f6ff"), 1.1);
}

const FACES: FaceName[] = ["-x", "+x", "-y", "+y", "-z", "+z"];

export function buildRoom(b: Builder, spec: RoomSpec, colliders: Collider[]) {
  const tile = spec.tile ?? 1.25;
  for (const face of FACES) {
    if (spec.open?.includes(face)) continue;
    const f = frame(spec.min, spec.max, face);
    const openings = (spec.holes ?? []).filter((h) => h.face === face).map((h) => toOpening(f, h));
    const col = spec.faces?.[face] ?? (face === "-y" ? spec.floor ?? FLOOR : face === "+y" ? spec.ceiling ?? CEIL : spec.wall ?? WALL);
    b.panelWall(f.origin, f.u, f.v, f.uLen, f.vLen, col, openings, tile);
    if (face === "+y" && spec.strips !== false) ceilingStrip(b, spec.min, spec.max);
    for (const r of solidRects(f.uLen, f.vLen, openings)) colliders.push(rectCollider(f, r));
    if (face !== "-y" && face !== "+y") {
      const at = (u: number, v: number, n: number): V3 => [0, 1, 2].map((i) => f.origin[i] + f.u[i] * u + f.v[i] * v + f.n[i] * n) as V3;
      const segs = solidRects(f.uLen, 0.12, openings.filter((o) => o.v0 < 0.2));
      for (const s of segs) b.quad(at(s.u0, 0.32, 0.012), at(s.u1, 0.32, 0.012), at(s.u1, 0.44, 0.012), at(s.u0, 0.44, 0.012), TRIM, -0.15);
    }
  }
}

export function frameDoor(b: Builder, center: V3, normalAxis: "x" | "z", width: number, height: number, col = HAZARD) {
  const t = 0.16;
  const d = 0.22;
  const [cx, cy, cz] = center;
  const w = width / 2;
  if (normalAxis === "z") {
    b.box([cx - w - t, cy, cz - d], [cx - w, cy + height, cz + d], col);
    b.box([cx + w, cy, cz - d], [cx + w + t, cy + height, cz + d], col);
    b.box([cx - w - t, cy + height, cz - d], [cx + w + t, cy + height + t, cz + d], DARK);
  } else {
    b.box([cx - d, cy, cz - w - t], [cx + d, cy + height, cz - w], col);
    b.box([cx - d, cy, cz + w], [cx + d, cy + height, cz + w + t], col);
    b.box([cx - d, cy + height, cz - w - t], [cx + d, cy + height + t, cz + w + t], DARK);
  }
}

export interface Octagon {
  center: V3;
  apothem: number;
  height: number;
  holes: { side: number; width: number; height: number }[];
}

export function buildOctagon(b: Builder, o: Octagon, colliders: Collider[]) {
  const R = o.apothem / Math.cos(Math.PI / 8);
  const vert = (k: number): V3 => {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    return [o.center[0] + Math.cos(a) * R, o.center[1], o.center[2] + Math.sin(a) * R];
  };
  for (let k = 0; k < 8; k++) {
    const p0 = vert(k);
    const p1 = vert(k + 1);
    const len = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
    const u: V3 = [(p1[0] - p0[0]) / len, 0, (p1[2] - p0[2]) / len];
    const hole = o.holes.find((h) => h.side === k);
    const openings = hole ? [{ u0: len / 2 - hole.width / 2, u1: len / 2 + hole.width / 2, v0: 0, v1: hole.height }] : [];
    b.panelWall(p0, u, [0, 1, 0], len, o.height, k % 2 ? WALL_DIM : WALL, openings, 1.25);
    const n: V3 = [-u[2], 0, u[0]];
    const mid = (p0[0] + p1[0]) / 2;
    const midZ = (p0[2] + p1[2]) / 2;
    const yaw = Math.atan2(u[0], u[2]);
    for (const r of solidRects(len, o.height, openings)) {
      const cu = (r.u0 + r.u1) / 2 - len / 2;
      colliders.push({
        center: [mid + u[0] * cu - n[0] * THICK * 0.5, o.center[1] + (r.v0 + r.v1) / 2, midZ + u[2] * cu - n[2] * THICK * 0.5],
        half: [THICK / 2, (r.v1 - r.v0) / 2, (r.u1 - r.u0) / 2 + 0.05],
        yaw,
      });
    }
    const at = (uu: number, v: number): V3 => [p0[0] + u[0] * uu + n[0] * 0.012, o.center[1] + v, p0[2] + u[2] * uu + n[2] * 0.012];
    for (const s of solidRects(len, 0.12, openings)) b.quad(at(s.u0, 0.32), at(s.u1, 0.32), at(s.u1, 0.44), at(s.u0, 0.44), TRIM, -0.15);
  }
  const c = o.center;
  const top: V3 = [c[0], c[1] + o.height, c[2]];
  const rings = [0, 0.33, 0.66, 1];
  for (let k = 0; k < 8; k++) {
    const a = vert(k);
    const bb = vert(k + 1);
    for (let i = 0; i < rings.length - 1; i++) {
      const lerp = (p: V3, t: number, y: number): V3 => [c[0] + (p[0] - c[0]) * t, y, c[2] + (p[2] - c[2]) * t];
      const tone = FLOOR.clone().multiplyScalar(0.88 + 0.24 * ((k + i) % 2));
      const r0 = rings[i];
      const r1 = rings[i + 1];
      if (r0 === 0) {
        b.tri(lerp(a, 0, c[1]), lerp(bb, r1, c[1]), lerp(a, r1, c[1]), tone);
        b.tri(lerp(a, 0, top[1]), lerp(a, r1, top[1]), lerp(bb, r1, top[1]), CEIL);
      } else {
        b.quad(lerp(a, r0, c[1]), lerp(bb, r0, c[1]), lerp(bb, r1, c[1]), lerp(a, r1, c[1]), tone);
        b.quad(lerp(a, r0, top[1]), lerp(a, r1, top[1]), lerp(bb, r1, top[1]), lerp(bb, r0, top[1]), CEIL.clone().multiplyScalar(0.92 + 0.1 * (k % 2)), i === 1 ? 0.8 : 0);
      }
    }
  }
  colliders.push({ center: [c[0], c[1] - THICK / 2, c[2]], half: [o.apothem + 0.5, THICK / 2, o.apothem + 0.5], yaw: 0 });
  colliders.push({ center: [c[0], c[1] + o.height + THICK / 2, c[2]], half: [o.apothem + 0.5, THICK / 2, o.apothem + 0.5], yaw: 0 });
}

export const emergency = (lamps: V3[]): Bake => ({
  lamps: lamps.map((pos): Lamp => ({ pos, color: color("#ff5a5f"), power: 0.85, range: 6.5 })),
  sky: color("#3a3a78"),
  ground: color("#15122c"),
});

export const powered = (lamps: V3[], tint = "#fff4e2", power = 1.1, range = 9): Bake => ({
  lamps: lamps.map((pos): Lamp => ({ pos, color: color(tint), power, range })),
  sky: color("#8d91a6"),
  ground: color("#343849"),
});

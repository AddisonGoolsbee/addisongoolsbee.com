import { Vector2, Vector3 } from "three";
import { HULL_PROFILE } from "../../engine/props/jug/model";

export type Poly = Vector2[];

export function jugOutline(height: number): Poly {
  const top = HULL_PROFILE[HULL_PROFILE.length - 1][1];
  const k = height / top;
  const right = HULL_PROFILE.map(([r, y]) => new Vector2(r * k, y * k - height / 2));
  const left = right
    .slice()
    .reverse()
    .map((p) => new Vector2(-p.x, p.y));
  return [...right, ...left];
}

export function clip(poly: Poly, axis: "x" | "y", value: number, keepBelow: boolean): Poly {
  const inside = (p: Vector2) => (keepBelow ? p[axis] <= value : p[axis] >= value);
  const out: Poly = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ia = inside(a);
    const ib = inside(b);
    if (ia) out.push(a.clone());
    if (ia !== ib) {
      const t = (value - a[axis]) / (b[axis] - a[axis]);
      out.push(a.clone().lerp(b, t));
    }
  }
  return out;
}

export function area(poly: Poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += poly[i].cross(poly[(i + 1) % poly.length]);
  return s / 2;
}

export function split(poly: Poly, rows: number[], cols: number[][]): Poly[] {
  const pieces: Poly[] = [];
  const ys = [-Infinity, ...rows, Infinity];
  for (let i = 0; i < ys.length - 1; i++) {
    const band = clip(clip(poly, "y", ys[i], false), "y", ys[i + 1], true);
    const xs = [-Infinity, ...(cols[i] ?? []), Infinity];
    for (let j = 0; j < xs.length - 1; j++) {
      const piece = clip(clip(band, "x", xs[j], false), "x", xs[j + 1], true);
      if (piece.length >= 3 && Math.abs(area(piece)) > 1e-3) pieces.push(piece);
    }
  }
  return pieces;
}

export interface View {
  eye: Vector3;
  forward: Vector3;
  right: Vector3;
  up: Vector3;
  distance: number;
}

export function viewOf(eye: Vector3, toward: Vector3, distance: number): View {
  const forward = toward.clone().sub(eye).normalize();
  const right = forward.clone().cross(new Vector3(0, 1, 0)).normalize();
  const up = right.clone().cross(forward);
  return { eye: eye.clone(), forward, right, up, distance };
}

export function ray(v: View, p: Vector2) {
  return v.forward.clone().multiplyScalar(v.distance).addScaledVector(v.right, p.x).addScaledVector(v.up, p.y).normalize();
}

export function lift(v: View, poly: Poly, depth: number, normal: Vector3) {
  const c = poly.reduce((s, p) => s.add(p), new Vector2()).divideScalar(poly.length);
  const anchor = v.eye.clone().addScaledVector(ray(v, c), depth);
  return poly.map((p) => {
    const d = ray(v, p);
    const t = anchor.clone().sub(v.eye).dot(normal) / d.dot(normal);
    return v.eye.clone().addScaledVector(d, t);
  });
}

export function project(v: View, p: Vector3) {
  const d = p.clone().sub(v.eye);
  const z = d.dot(v.forward);
  return new Vector2((d.dot(v.right) / z) * v.distance, (d.dot(v.up) / z) * v.distance);
}

export function tilt(v: View, a: number, b: number, max: number) {
  const n = v.forward.clone().negate();
  return n.applyAxisAngle(v.up, (a - 0.5) * 2 * max).applyAxisAngle(v.right, (b - 0.5) * 2 * max).normalize();
}

export function hull2(poly: Poly) {
  const idx = poly.map((_, i) => i).sort((a, b) => poly[a].x - poly[b].x || poly[a].y - poly[b].y);
  const turn = (o: number, a: number, b: number) => (poly[a].x - poly[o].x) * (poly[b].y - poly[o].y) - (poly[a].y - poly[o].y) * (poly[b].x - poly[o].x);
  const half = (order: number[]) => {
    const h: number[] = [];
    for (const i of order) {
      while (h.length >= 2 && turn(h[h.length - 2], h[h.length - 1], i) <= 1e-9) h.pop();
      h.push(i);
    }
    h.pop();
    return h;
  };
  return [...half(idx), ...half(idx.slice().reverse())];
}

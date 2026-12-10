import { Vector3 } from "three";
import type { WorldHull } from "./collide";

export function raySphere(o: Vector3, d: Vector3, c: Vector3, r: number) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  if (cc < 0) return null;
  const h = b * b - cc;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : null;
}

const ba = new Vector3();
const oa = new Vector3();
const oc = new Vector3();

export function rayCapsule(o: Vector3, d: Vector3, pa: Vector3, pb: Vector3, r: number) {
  ba.subVectors(pb, pa);
  const baba = ba.dot(ba);
  if (baba < 1e-12) return raySphere(o, d, pa, r);
  oa.subVectors(o, pa);
  const bard = ba.dot(d);
  const baoa = ba.dot(oa);
  const rdoa = d.dot(oa);
  const oaoa = oa.dot(oa);
  const a = baba - bard * bard;
  const b = baba * rdoa - baoa * bard;
  const c = baba * oaoa - baoa * baoa - r * r * baba;
  if (c < 0 && baoa > 0 && baoa < baba) return null;
  let h = b * b - a * c;
  if (h < 0) return null;
  if (a > 1e-12) {
    const t = (-b - Math.sqrt(h)) / a;
    const y = baoa + t * bard;
    if (y > 0 && y < baba) return t >= 0 ? t : null;
    oc.copy(y <= 0 ? oa : oc.subVectors(o, pb));
  } else {
    oc.copy(baoa <= baba / 2 ? oa : oc.subVectors(o, pb));
  }
  const bb = d.dot(oc);
  const cc = oc.dot(oc) - r * r;
  h = bb * bb - cc;
  if (h <= 0) return null;
  const t = -bb - Math.sqrt(h);
  return t >= 0 ? t : null;
}

export function rayHull(o: Vector3, d: Vector3, h: WorldHull, max: number) {
  let enter = 0;
  let exit = max;
  let face = -1;
  for (let f = 0; f < h.normals.length; f++) {
    const n = h.normals[f];
    const denom = n.dot(d);
    const dist = n.dot(o) - h.offsets[f];
    if (Math.abs(denom) < 1e-12) {
      if (dist > 0) return null;
      continue;
    }
    const t = -dist / denom;
    if (denom < 0) {
      if (t > enter) {
        enter = t;
        face = f;
      }
    } else if (t < exit) exit = t;
    if (enter > exit) return null;
  }
  return face < 0 ? null : { distance: enter, normal: h.normals[face].clone() };
}

export function rayBox(o: Vector3, d: Vector3, min: Vector3, max: Vector3, limit: number) {
  let lo = 0;
  let hi = limit;
  for (const axis of ["x", "y", "z"] as const) {
    const inv = 1 / d[axis];
    let t0 = (min[axis] - o[axis]) * inv;
    let t1 = (max[axis] - o[axis]) * inv;
    if (t0 > t1) [t0, t1] = [t1, t0];
    lo = Math.max(lo, t0);
    hi = Math.min(hi, t1);
    if (lo > hi) return false;
  }
  return true;
}

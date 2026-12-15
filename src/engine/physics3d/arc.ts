import { Vector3 } from "three";
import type { Body } from "./body";
import { segment } from "./collide";
import { gravityAt, zonesNear, type Zone } from "./gravity";
import { rayCapsule, raySphere } from "./raycast";
import type { World } from "./world";

export const ARC = { seconds: 2, samples: 30 };

export interface Arc {
  points: Vector3[];
  count: number;
  landed: boolean;
  touch: Vector3;
  normal: Vector3;
  body: Body | null;
  velocity: Vector3;
  speeds: Vector3[];
  time: number;
}

export interface ThrowTarget {
  at: Vector3;
  up: Vector3;
  radius: number;
}

export const createArc = (samples = ARC.samples): Arc => ({
  points: Array.from({ length: samples + 1 }, () => new Vector3()),
  count: 0,
  landed: false,
  touch: new Vector3(),
  normal: new Vector3(),
  body: null,
  velocity: new Vector3(),
  speeds: Array.from({ length: samples + 1 }, () => new Vector3()),
  time: 0,
});

const p = new Vector3();
const v = new Vector3();
const g = new Vector3();
const seg = new Vector3();
const rel = new Vector3();
const lo = new Vector3();
const hi = new Vector3();
const P0 = new Vector3();
const P1 = new Vector3();
const near: Body[] = [];
const local: Zone[] = [];

function prune(world: World, from: Vector3, speed: number, seconds: number) {
  let g = 0;
  for (const z of world.zones) if (z.kind !== "spin") g = Math.max(g, z.g);
  return zonesNear(world.zones, from, speed * seconds + 0.5 * g * seconds * seconds + 1, local);
}
const hit = { t: 0, normal: new Vector3(), body: null as Body | null };

function fatHull(o: Vector3, d: Vector3, b: Body, max: number, r: number, normal: Vector3) {
  let enter = 0;
  let exit = max;
  let face = -1;
  for (let f = 0; f < b.worldNormals.length; f++) {
    const n = b.worldNormals[f];
    const denom = n.dot(d);
    const dist = n.dot(o) - b.worldOffsets[f] - r;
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
  if (face < 0) return null;
  normal.copy(b.worldNormals[face]);
  return enter;
}

const normal = new Vector3();
const c = new Vector3();

function sweep(world: World, o: Vector3, d: Vector3, max: number, r: number) {
  let best = max;
  let found = false;
  for (const b of near) {
    const s = b.shape;
    let t: number | null;
    if (s.type === "hull") t = fatHull(o, d, b, best, r, normal);
    else {
      segment(b, P0, P1);
      t = s.type === "sphere" ? raySphere(o, d, b.position, s.radius + r) : rayCapsule(o, d, P0, P1, s.radius + r);
      if (t !== null && t <= best) {
        c.copy(o).addScaledVector(d, t);
        const axis = P1.sub(P0);
        const k = axis.lengthSq() > 1e-12 ? Math.min(1, Math.max(0, rel.subVectors(c, P0).dot(axis) / axis.lengthSq())) : 0;
        normal.copy(c).sub(P0.addScaledVector(axis, k)).normalize();
      }
    }
    if (t === null || t > best) continue;
    best = t;
    found = true;
    hit.normal.copy(normal);
    hit.body = b;
  }
  for (const { mesh } of world.meshes) {
    const m = mesh.raycast(o, d, best + r);
    if (!m) continue;
    const into = d.dot(m.normal);
    const t = into < -1e-6 ? Math.max(0, (r - rel.subVectors(o, m.point).dot(m.normal)) / into) : m.distance;
    if (t > best) continue;
    best = t;
    found = true;
    hit.normal.copy(m.normal);
    hit.body = null;
  }
  hit.t = best;
  return found;
}

export function trace(world: World, body: Body, from: Vector3, velocity: Vector3, arc: Arc, filter: (b: Body) => boolean, seconds = ARC.seconds) {
  const h = world.fixed / world.substeps;
  const total = Math.round(seconds / h);
  const every = Math.ceil(total / (arc.points.length - 1));
  const r = body.radius;
  const zones = prune(world, from, velocity.length(), seconds);
  p.copy(from);
  v.copy(velocity);
  arc.points[0].copy(from);
  lo.copy(from);
  hi.copy(from);
  let n = 1;
  for (let i = 1; i <= total; i++) {
    v.addScaledVector(gravityAt(zones, p, g), h * body.gravityScale);
    v.multiplyScalar(1 / (1 + h * body.linearDamping));
    p.addScaledVector(v, h);
    if (i % every && i < total) continue;
    arc.speeds[n].copy(v);
    arc.points[n++].copy(p);
    lo.min(p);
    hi.max(p);
  }
  lo.subScalar(r);
  hi.addScalar(r);
  near.length = 0;
  for (const b of world.bodies)
    if (b.query && filter(b) && b.min.x <= hi.x && b.max.x >= lo.x && b.min.y <= hi.y && b.max.y >= lo.y && b.min.z <= hi.z && b.max.z >= lo.z) near.push(b);
  arc.count = n;
  arc.landed = false;
  arc.body = null;
  arc.time = total * h;
  arc.velocity.copy(v);
  for (let i = 1; i < n; i++) {
    const last = arc.points[i - 1];
    seg.subVectors(arc.points[i], last);
    const len = seg.length();
    seg.divideScalar(len);
    if (!sweep(world, last, seg, len, r)) continue;
    arc.points[i].copy(last).addScaledVector(seg, hit.t);
    arc.count = i + 1;
    arc.touch.copy(arc.points[i]).addScaledVector(hit.normal, -r);
    arc.normal.copy(hit.normal);
    arc.body = hit.body;
    arc.velocity.copy(arc.speeds[i]);
    arc.time = Math.min(total, (i - 1 + hit.t / len) * every) * h;
    arc.landed = true;
    break;
  }
  return arc;
}

export const lands = (arc: Arc, t: ThrowTarget) => {
  if (!arc.landed || arc.normal.dot(t.up) < 0.9) return false;
  rel.subVectors(arc.touch, t.at);
  const height = rel.dot(t.up);
  return Math.abs(height) < 0.1 && rel.addScaledVector(t.up, -height).length() < t.radius;
};

const LOB = { from: 0.4, to: 1.8, step: 0.1, tries: 5 };
const aim = new Vector3();
const shot = new Vector3();
const flat = new Vector3();

function shoot(world: World, zones: readonly Zone[], body: Body, from: Vector3, to: Vector3, time: number, out: Vector3) {
  const h = world.fixed / world.substeps;
  const n = Math.round(time / h);
  gravityAt(zones, p.lerpVectors(from, to, 0.5), g);
  out.subVectors(to, from).divideScalar(time).addScaledVector(g, (-time / 2) * body.gravityScale);
  for (let k = 0; k < LOB.tries; k++) {
    p.copy(from);
    v.copy(out);
    for (let i = 0; i < n; i++) {
      v.addScaledVector(gravityAt(zones, p, g), h * body.gravityScale);
      v.multiplyScalar(1 / (1 + h * body.linearDamping));
      p.addScaledVector(v, h);
    }
    rel.subVectors(to, p);
    if (rel.lengthSq() < 1e-4) break;
    out.addScaledVector(rel, 1 / (n * h));
  }
}

export function lob(world: World, body: Body, from: Vector3, target: ThrowTarget, maxSpeed: number, arc: Arc, filter: (b: Body) => boolean, out: Vector3) {
  aim.copy(target.at).addScaledVector(target.up, body.radius);
  const zones = [...prune(world, from, maxSpeed, LOB.to)];
  let best = Infinity;
  for (let time = LOB.from; time <= LOB.to + 1e-9; time += LOB.step) {
    shoot(world, zones, body, from, aim, time, shot);
    if (shot.length() > maxSpeed) continue;
    trace(world, body, from, shot, arc, filter);
    if (!lands(arc, target)) continue;
    const slide = flat.copy(arc.velocity).projectOnPlane(target.up).length();
    if (slide >= best) continue;
    best = slide;
    out.copy(shot);
  }
  if (best === Infinity) return false;
  trace(world, body, from, out, arc, filter);
  return true;
}

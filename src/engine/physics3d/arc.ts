import { Vector3 } from "three";
import type { Body } from "./body";
import { segment } from "./collide";
import { gravityAt, zonesNear, type Zone } from "./gravity";
import { rayCapsule, raySphere } from "./raycast";
import type { TriMesh } from "./terrain";
import type { World } from "./world";

export const ARC = { seconds: 2, samples: 30 };
export const arcWork = { steps: 0 };

export interface Arc {
  points: Vector3[];
  count: number;
  landed: boolean;
  touch: Vector3;
  normal: Vector3;
  velocity: Vector3;
  speeds: Vector3[];
  time: number;
}

export interface ThrowTarget {
  at: Vector3;
  up: Vector3;
  radius: number;
  weighed?: () => boolean;
}

export const createArc = (samples = ARC.samples): Arc => ({
  points: Array.from({ length: samples + 1 }, () => new Vector3()),
  count: 0,
  landed: false,
  touch: new Vector3(),
  normal: new Vector3(),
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
const slo = new Vector3();
const shi = new Vector3();
const P0 = new Vector3();
const P1 = new Vector3();
const near: Body[] = [];
const meshes: TriMesh[] = [];
const local: Zone[] = [];
const solving: Zone[] = [];

function prune(world: World, from: Vector3, speed: number, seconds: number, out: Zone[]) {
  let pull = 0;
  for (const z of world.zones) if (z.kind !== "spin") pull = Math.max(pull, z.g);
  return zonesNear(world.zones, from, speed * seconds + 0.5 * pull * seconds * seconds + 1, out);
}

const hit = { t: 0, normal: new Vector3(), gap: 0 };
const normal = new Vector3();
const c = new Vector3();

function fatHull(o: Vector3, d: Vector3, b: Body, max: number, r: number) {
  let enter = 0;
  let exit = max;
  let face = -1;
  let nearest = 0;
  let least = -Infinity;
  for (let f = 0; f < b.worldNormals.length; f++) {
    const n = b.worldNormals[f];
    const denom = n.dot(d);
    const dist = n.dot(o) - b.worldOffsets[f] - r;
    if (dist > least) {
      least = dist;
      nearest = f;
    }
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
  if (face < 0) {
    if (b.worldNormals[nearest].dot(d) >= 0) return null;
    normal.copy(b.worldNormals[nearest]);
    return 0;
  }
  normal.copy(b.worldNormals[face]);
  return enter;
}

function inward(o: Vector3, d: Vector3, radius: number) {
  e.subVectors(P1, P0);
  const length = e.lengthSq();
  const k = length > 1e-12 ? Math.min(1, Math.max(0, w.subVectors(o, P0).dot(e) / length)) : 0;
  w.copy(o).sub(P0).addScaledVector(e, -k);
  return w.lengthSq() < radius * radius && w.dot(d) < 0;
}

const A = new Vector3();
const B = new Vector3();
const C = new Vector3();
const N = new Vector3();
const q = new Vector3();
const e = new Vector3();
const w = new Vector3();
const sw = { o: new Vector3(), d: new Vector3(), r: 0, mesh: null as TriMesh | null, best: 0, found: false };

const side = (from: Vector3, to: Vector3) => e.subVectors(to, from).cross(w.subVectors(q, from)).dot(N) >= 0;

const near3 = new Vector3();
const closest = { d: 0 };

function rimEdge(from: Vector3, to: Vector3, at: Vector3) {
  e.subVectors(to, from);
  const k = Math.min(1, Math.max(0, w.subVectors(at, from).dot(e) / e.lengthSq()));
  near3.copy(from).addScaledVector(e, k);
  const d = near3.distanceToSquared(at);
  if (d >= closest.d) return;
  closest.d = d;
  hit.normal.subVectors(at, near3);
}

function rim(at: Vector3, r: number) {
  closest.d = r * r;
  rimEdge(A, B, at);
  rimEdge(B, C, at);
  rimEdge(C, A, at);
  if (closest.d >= r * r) return false;
  if (closest.d < 1e-12) hit.normal.copy(N);
  else hit.normal.normalize();
  hit.gap = Math.sqrt(closest.d);
  return true;
}

function edge(from: Vector3, to: Vector3) {
  const t = rayCapsule(sw.o, sw.d, from, to, sw.r);
  if (t === null || t > sw.best) return;
  c.copy(sw.o).addScaledVector(sw.d, t);
  e.subVectors(to, from);
  const k = Math.min(1, Math.max(0, w.subVectors(c, from).dot(e) / e.lengthSq()));
  sw.best = t;
  sw.found = true;
  hit.normal.copy(c).sub(w.copy(from).addScaledVector(e, k)).normalize();
  hit.gap = sw.r;
}

function triangle(t: number) {
  const m = sw.mesh!;
  m.vertex(t, 0, A);
  m.vertex(t, 1, B);
  m.vertex(t, 2, C);
  m.normal(t, N);
  const dist = N.dot(rel.subVectors(sw.o, A));
  if (dist < 0) {
    const rise = N.dot(sw.d);
    if (rise <= 1e-9) return;
    const at = -dist / rise;
    if (at > sw.best) return;
    q.copy(sw.o).addScaledVector(sw.d, at);
    if (side(A, B) && side(B, C) && side(C, A)) {
      hit.normal.copy(N);
      hit.gap = 0;
    } else if (!rim(q, sw.r)) return;
    sw.best = at;
    sw.found = true;
    return;
  }
  const into = N.dot(sw.d);
  if (dist >= sw.r && into >= -1e-9) return;
  if (dist >= sw.r) {
    const at = (sw.r - dist) / into;
    if (at > sw.best) return;
    q.copy(sw.o).addScaledVector(sw.d, at).addScaledVector(N, -sw.r);
    if (side(A, B) && side(B, C) && side(C, A)) {
      sw.best = at;
      sw.found = true;
      hit.normal.copy(N);
      hit.gap = sw.r;
      return;
    }
  } else {
    q.copy(sw.o).addScaledVector(N, -dist);
    if (side(A, B) && side(B, C) && side(C, A)) return;
  }
  edge(A, B);
  edge(B, C);
  edge(C, A);
}

const overlaps = (min: Vector3, max: Vector3) => min.x <= shi.x && max.x >= slo.x && min.y <= shi.y && max.y >= slo.y && min.z <= shi.z && max.z >= slo.z;

function sweep(o: Vector3, d: Vector3, max: number, r: number) {
  slo.copy(o).min(c.copy(o).addScaledVector(d, max)).subScalar(r);
  shi.copy(o).max(c).addScalar(r);
  let best = max;
  let found = false;
  for (const b of near) {
    if (!overlaps(b.min, b.max)) continue;
    const s = b.shape;
    let t: number | null;
    if (s.type === "hull") t = fatHull(o, d, b, best, r);
    else {
      segment(b, P0, P1);
      t = s.type === "sphere" ? raySphere(o, d, b.position, s.radius + r) : rayCapsule(o, d, P0, P1, s.radius + r);
      if (t === null && inward(o, d, s.radius + r)) t = 0;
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
    hit.gap = r;
  }
  sw.o.copy(o);
  sw.d.copy(d);
  sw.r = r;
  sw.best = best;
  sw.found = found;
  for (const m of meshes) {
    if (!overlaps(m.min, m.max)) continue;
    sw.mesh = m;
    m.query(slo, shi, triangle);
  }
  hit.t = sw.best;
  return sw.found;
}

const end = new Vector3();

export function cast(world: World, from: Vector3, dir: Vector3, max: number, r: number, filter: (b: Body) => boolean) {
  world.refresh();
  lo.copy(from).min(end.copy(from).addScaledVector(dir, max)).subScalar(r);
  hi.copy(from).max(end).addScalar(r);
  near.length = 0;
  for (const b of world.bodies)
    if (b.query && b.touch !== "loose" && filter(b) && b.min.x <= hi.x && b.max.x >= lo.x && b.min.y <= hi.y && b.max.y >= lo.y && b.min.z <= hi.z && b.max.z >= lo.z) near.push(b);
  meshes.length = 0;
  for (const { mesh: m } of world.meshes) if (m.min.x <= hi.x && m.max.x >= lo.x && m.min.y <= hi.y && m.max.y >= lo.y && m.min.z <= hi.z && m.max.z >= lo.z) meshes.push(m);
  return sweep(from, dir, max, r) ? hit.t : null;
}

export function trace(world: World, body: Body, from: Vector3, velocity: Vector3, arc: Arc, filter: (b: Body) => boolean, seconds = ARC.seconds) {
  const h = world.fixed / world.substeps;
  const total = Math.round(seconds / h);
  const every = Math.ceil(total / (arc.points.length - 1));
  const r = body.radius;
  arcWork.steps += total;
  const zones = prune(world, from, velocity.length(), seconds, local);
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
  meshes.length = 0;
  for (const { mesh: m } of world.meshes) if (m.min.x <= hi.x && m.max.x >= lo.x && m.min.y <= hi.y && m.max.y >= lo.y && m.min.z <= hi.z && m.max.z >= lo.z) meshes.push(m);
  arc.count = n;
  arc.landed = false;
  arc.time = total * h;
  arc.velocity.copy(v);
  for (let i = 1; i < n; i++) {
    const last = arc.points[i - 1];
    seg.subVectors(arc.points[i], last);
    const len = seg.length();
    seg.divideScalar(len);
    if (!sweep(last, seg, len, r)) continue;
    arc.points[i].copy(last).addScaledVector(seg, hit.t);
    arc.count = i + 1;
    arc.touch.copy(arc.points[i]).addScaledVector(hit.normal, -hit.gap);
    arc.normal.copy(hit.normal);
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
    arcWork.steps += n;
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

export function lobAt(world: World, body: Body, from: Vector3, target: ThrowTarget, time: number, maxSpeed: number, arc: Arc, filter: (b: Body) => boolean, out: Vector3) {
  aim.copy(target.at).addScaledVector(target.up, body.radius);
  shoot(world, prune(world, from, maxSpeed, time, solving), body, from, aim, time, shot);
  if (shot.length() > maxSpeed) return false;
  trace(world, body, from, shot, arc, filter);
  if (!lands(arc, target)) return false;
  out.copy(shot);
  return true;
}

export function lob(world: World, body: Body, from: Vector3, target: ThrowTarget, maxSpeed: number, arc: Arc, filter: (b: Body) => boolean, out: Vector3) {
  aim.copy(target.at).addScaledVector(target.up, body.radius);
  const zones = prune(world, from, maxSpeed, LOB.to, solving);
  let best = Infinity;
  let when = 0;
  for (let time = LOB.from; time <= LOB.to + 1e-9; time += LOB.step) {
    shoot(world, zones, body, from, aim, time, shot);
    if (shot.length() > maxSpeed) continue;
    trace(world, body, from, shot, arc, filter);
    if (!lands(arc, target)) continue;
    const slide = flat.copy(arc.velocity).projectOnPlane(target.up).length();
    if (slide >= best) continue;
    best = slide;
    when = time;
    out.copy(shot);
  }
  if (best === Infinity) return null;
  trace(world, body, from, out, arc, filter);
  return when;
}

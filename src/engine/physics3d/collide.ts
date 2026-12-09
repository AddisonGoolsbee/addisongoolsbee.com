import { Vector3 } from "three";
import type { Body } from "./body";
import type { Hull } from "./hull";

export interface WorldHull {
  hull: Hull;
  verts: Vector3[];
  normals: Vector3[];
  offsets: number[];
  center: Vector3;
  faceLimit: number;
}

export interface RawContact {
  point: Vector3;
  depth: number;
}

export interface Collision {
  normal: Vector3;
  points: RawContact[];
}

const EPS = 1e-9;

export function bodyHull(body: Body, stamp: number): WorldHull {
  if (body.shape.type !== "hull") throw new Error("not a hull");
  const hull = body.shape.hull;
  if (body.stamp !== stamp && !(body.kind === "static" && body.stamp >= 0)) {
    body.stamp = stamp;
    if (body.worldVerts.length !== hull.verts.length) {
      body.worldVerts = hull.verts.map(() => new Vector3());
      body.worldNormals = hull.faces.map(() => new Vector3());
      body.worldOffsets = hull.faces.map(() => 0);
    }
    hull.verts.forEach((v, i) => body.worldVerts[i].copy(v).applyQuaternion(body.quaternion).add(body.position));
    hull.faces.forEach((f, i) => {
      const n = body.worldNormals[i].copy(f.normal).applyQuaternion(body.quaternion);
      body.worldOffsets[i] = f.offset + n.dot(body.position);
    });
  }
  return {
    hull,
    verts: body.worldVerts,
    normals: body.worldNormals,
    offsets: body.worldOffsets,
    center: body.position,
    faceLimit: hull.faces.length,
  };
}

export function segment(body: Body, a: Vector3, b: Vector3) {
  const shape = body.shape;
  const half = shape.type === "capsule" ? shape.half : 0;
  a.set(0, half, 0).applyQuaternion(body.quaternion);
  b.copy(a).negate().add(body.position);
  a.add(body.position);
}

const d1 = new Vector3();
const d2 = new Vector3();
const rr = new Vector3();

export function closestSegments(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3, c1: Vector3, c2: Vector3) {
  d1.subVectors(q1, p1);
  d2.subVectors(q2, p2);
  rr.subVectors(p1, p2);
  const a = d1.dot(d1);
  const e = d2.dot(d2);
  const f = d2.dot(rr);
  let s = 0;
  let t = 0;
  if (a <= EPS && e <= EPS) {
    s = t = 0;
  } else if (a <= EPS) {
    t = clamp01(f / e);
  } else {
    const c = d1.dot(rr);
    if (e <= EPS) {
      s = clamp01(-c / a);
    } else {
      const b = d1.dot(d2);
      const denom = a * e - b * b;
      s = denom > EPS ? clamp01((b * f - c * e) / denom) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp01(-c / a);
      } else if (t > 1) {
        t = 1;
        s = clamp01((b - c) / a);
      }
    }
  }
  c1.copy(p1).addScaledVector(d1, s);
  c2.copy(p2).addScaledVector(d2, t);
  return c1.distanceTo(c2);
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

const ca = new Vector3();
const cb = new Vector3();
const tmp = new Vector3();
const tmp2 = new Vector3();

function anyPerpendicular(v: Vector3, out: Vector3) {
  if (Math.abs(v.x) < 0.57) out.set(0, v.z, -v.y);
  else out.set(v.z, 0, -v.x);
  return out.normalize();
}

export function roundedPair(
  a0: Vector3,
  a1: Vector3,
  ra: number,
  b0: Vector3,
  b1: Vector3,
  rb: number,
  margin: number,
): Collision | null {
  const dist = closestSegments(a0, a1, b0, b1, ca, cb);
  const reach = ra + rb;
  if (dist > reach + margin) return null;
  const normal = new Vector3();
  if (dist > 1e-7) normal.subVectors(cb, ca).divideScalar(dist);
  else anyPerpendicular(tmp.subVectors(a1, a0).lengthSq() > EPS ? tmp : tmp.set(0, 1, 0), normal);
  const da = tmp.subVectors(a1, a0);
  const db = tmp2.subVectors(b1, b0);
  const la = da.length();
  const lb = db.length();
  const points: RawContact[] = [];
  if (la > 1e-4 && lb > 1e-4 && Math.abs(da.dot(db)) / (la * lb) > 0.995) {
    const dir = da.clone().divideScalar(la);
    const s0 = clampRange(dir.dot(cb.subVectors(b0, a0)), 0, la);
    const s1 = clampRange(dir.dot(cb.subVectors(b1, a0)), 0, la);
    if (Math.abs(s1 - s0) > 1e-3) {
      for (const s of [s0, s1]) {
        const pa = a0.clone().addScaledVector(dir, s);
        closestSegments(pa, pa, b0, b1, ca, cb);
        const d = ca.distanceTo(cb);
        if (d <= reach + margin) points.push(mid(pa, ra, cb, rb, normal, reach - d));
      }
      if (points.length) return { normal, points };
    }
  }
  points.push(mid(ca, ra, cb, rb, normal, reach - dist));
  return { normal, points };
}

function mid(pa: Vector3, ra: number, pb: Vector3, rb: number, n: Vector3, depth: number): RawContact {
  const point = pa.clone().addScaledVector(n, ra).add(pb.clone().addScaledVector(n, -rb)).multiplyScalar(0.5);
  return { point, depth };
}

const clampRange = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

function insideFace(h: WorldHull, f: number, q: Vector3) {
  const loop = h.hull.faces[f].verts;
  const n = h.normals[f];
  for (let i = 0; i < loop.length; i++) {
    const va = h.verts[loop[i]];
    const vb = h.verts[loop[(i + 1) % loop.length]];
    tmp.subVectors(vb, va).cross(n);
    if (tmp.dot(tmp2.subVectors(q, va)) > 1e-9) return false;
  }
  return true;
}

const flatPierce = new Vector3();

function pierces(h: WorldHull, p0: Vector3, p1: Vector3, flat: boolean) {
  if (flat) {
    const n = h.normals[0];
    const s0 = n.dot(p0) - h.offsets[0];
    const s1 = n.dot(p1) - h.offsets[0];
    if (s0 * s1 > 0 || s0 === s1) return false;
    flatPierce.lerpVectors(p0, p1, s0 / (s0 - s1));
    return insideFace(h, 0, flatPierce);
  }
  let enter = 0;
  let exit = 1;
  tmp.subVectors(p1, p0);
  for (let f = 0; f < h.normals.length; f++) {
    const n = h.normals[f];
    const num = h.offsets[f] - n.dot(p0);
    const den = n.dot(tmp);
    if (Math.abs(den) < EPS) {
      if (num < 0) return false;
      continue;
    }
    const t = num / den;
    if (den < 0) enter = Math.max(enter, t);
    else exit = Math.min(exit, t);
    if (enter > exit) return false;
  }
  return true;
}

const best = { dist: Infinity, face: 0, interior: false, p: new Vector3(), q: new Vector3() };
const candP = new Vector3();
const candQ = new Vector3();

export function segmentHull(
  h: WorldHull,
  p0: Vector3,
  p1: Vector3,
  radius: number,
  margin: number,
  flat: boolean,
): Collision | null {
  if (pierces(h, p0, p1, flat)) {
    let face = 0;
    let sep = -Infinity;
    for (let f = 0; f < h.faceLimit; f++) {
      const n = h.normals[f];
      const s = Math.min(n.dot(p0), n.dot(p1)) - h.offsets[f];
      if (s > sep) {
        sep = s;
        face = f;
      }
    }
    if (flat && sep < -radius - 0.5) return null;
    const n = h.normals[face];
    const points: RawContact[] = [];
    for (const p of p0.distanceToSquared(p1) < EPS ? [p0] : [p0, p1]) {
      const s = n.dot(p) - h.offsets[face];
      if (s < radius + margin && (!flat || s > -radius - 0.5))
        points.push({ point: p.clone().addScaledVector(n, -(radius + s) / 2), depth: radius - s });
    }
    return points.length ? { normal: n.clone(), points } : null;
  }
  best.dist = Infinity;
  for (let f = 0; f < h.faceLimit; f++) {
    const n = h.normals[f];
    const off = h.offsets[f];
    const s0 = n.dot(p0) - off;
    const s1 = n.dot(p1) - off;
    if (Math.max(s0, s1) < -1e-6) continue;
    for (const [p, s] of [
      [p0, s0],
      [p1, s1],
    ] as const) {
      if (s < 0 || s >= best.dist) continue;
      candQ.copy(p).addScaledVector(n, -s);
      if (!insideFace(h, f, candQ)) continue;
      best.dist = s;
      best.face = f;
      best.interior = true;
      best.p.copy(p);
      best.q.copy(candQ);
    }
    const loop = h.hull.faces[f].verts;
    for (let i = 0; i < loop.length; i++) {
      const d = closestSegments(p0, p1, h.verts[loop[i]], h.verts[loop[(i + 1) % loop.length]], candP, candQ);
      if (d < best.dist - 1e-9) {
        best.dist = d;
        best.face = f;
        best.interior = false;
        best.p.copy(candP);
        best.q.copy(candQ);
      }
    }
  }
  if (best.dist > radius + margin) return null;
  const normal = new Vector3();
  if (best.dist > 1e-7) normal.subVectors(best.p, best.q).divideScalar(best.dist);
  else normal.copy(h.normals[best.face]);
  if (flat && normal.dot(h.normals[0]) < 0) return null;
  const points: RawContact[] = [];
  const seg = tmp2.subVectors(p1, p0);
  const len = seg.length();
  if (best.interior && len > 1e-4 && Math.abs(seg.dot(h.normals[best.face])) < 0.12 * len) {
    const clipped = clipSegmentToFace(h, best.face, p0.clone(), p1.clone());
    if (clipped) {
      const n = h.normals[best.face];
      for (const p of clipped) {
        const s = n.dot(p) - h.offsets[best.face];
        if (s < radius + margin) points.push({ point: p.clone().addScaledVector(n, -(radius + s) / 2), depth: radius - s });
      }
      if (points.length) return { normal: n.clone(), points };
    }
  }
  points.push({
    point: best.p.clone().addScaledVector(normal, -radius).add(best.q).multiplyScalar(0.5),
    depth: radius - best.dist,
  });
  return { normal, points };
}

function clipSegmentToFace(h: WorldHull, f: number, a: Vector3, b: Vector3): [Vector3, Vector3] | null {
  const loop = h.hull.faces[f].verts;
  const n = h.normals[f];
  for (let i = 0; i < loop.length; i++) {
    const va = h.verts[loop[i]];
    const side = tmp.subVectors(h.verts[loop[(i + 1) % loop.length]], va).cross(n);
    const da = side.dot(ca.subVectors(a, va));
    const db = side.dot(cb.subVectors(b, va));
    if (da > 0 && db > 0) return null;
    if (da > 0) a.lerp(b, da / (da - db));
    else if (db > 0) b.lerp(a, db / (db - da));
  }
  return [a, b];
}

function faceQuery(a: WorldHull, b: WorldHull) {
  let sep = -Infinity;
  let face = -1;
  for (let f = 0; f < a.faceLimit; f++) {
    const n = a.normals[f];
    let min = Infinity;
    for (const v of b.verts) {
      const d = n.dot(v);
      if (d < min) min = d;
    }
    const s = min - a.offsets[f];
    if (s > sep) {
      sep = s;
      face = f;
    }
  }
  return { sep, face };
}

const e1 = new Vector3();
const e2 = new Vector3();
const axis = new Vector3();
const negU = new Vector3();
const negV = new Vector3();
const negE1 = new Vector3();
const negE2 = new Vector3();

function support(verts: Vector3[], dir: Vector3, sign: number) {
  let best = -Infinity;
  for (const v of verts) {
    const d = sign * dir.dot(v);
    if (d > best) best = d;
  }
  return sign * best;
}

function minkowskiFace(A: Vector3, B: Vector3, BxA: Vector3, C: Vector3, D: Vector3, DxC: Vector3) {
  const cba = C.dot(BxA);
  const dba = D.dot(BxA);
  const adc = A.dot(DxC);
  const bdc = B.dot(DxC);
  return cba * dba < 0 && adc * bdc < 0 && cba * bdc > 0;
}

function edgeQuery(a: WorldHull, b: WorldHull) {
  let sep = -Infinity;
  let ea = -1;
  let eb = -1;
  const normal = new Vector3();
  for (let i = 0; i < a.hull.edges.length; i++) {
    const edgeA = a.hull.edges[i];
    const pa = a.verts[edgeA.a];
    e1.subVectors(a.verts[edgeA.b], pa);
    negE1.copy(e1).negate();
    const u1 = a.normals[edgeA.left];
    const v1 = a.normals[edgeA.right];
    for (let j = 0; j < b.hull.edges.length; j++) {
      const edgeB = b.hull.edges[j];
      negU.copy(b.normals[edgeB.left]).negate();
      negV.copy(b.normals[edgeB.right]).negate();
      const pb = b.verts[edgeB.a];
      e2.subVectors(b.verts[edgeB.b], pb);
      negE2.copy(e2).negate();
      if (!minkowskiFace(u1, v1, negE1, negU, negV, negE2)) continue;
      axis.crossVectors(e1, e2);
      const len = axis.length();
      if (len < 0.005 * Math.sqrt(e1.lengthSq() * e2.lengthSq())) continue;
      axis.divideScalar(len);
      if (axis.dot(tmp.subVectors(pa, a.center)) < 0) axis.negate();
      const forward = support(b.verts, axis, -1) - support(a.verts, axis, 1);
      const backward = support(a.verts, axis, -1) - support(b.verts, axis, 1);
      if (backward > forward) axis.negate();
      const s = Math.max(forward, backward);
      if (s > sep) {
        sep = s;
        ea = i;
        eb = j;
        normal.copy(axis);
      }
    }
  }
  return { sep, ea, eb, normal };
}

function clipPolygon(points: Vector3[], va: Vector3, side: Vector3) {
  const out: Vector3[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const dp = side.dot(tmp.subVectors(p, va));
    const dq = side.dot(tmp.subVectors(q, va));
    if (dp <= 0) out.push(p);
    if (dp * dq < 0) out.push(p.clone().lerp(q, dp / (dp - dq)));
  }
  return out;
}

function faceContact(ref: WorldHull, face: number, inc: WorldHull, margin: number): RawContact[] {
  const n = ref.normals[face];
  let incident = 0;
  let min = Infinity;
  for (let f = 0; f < inc.normals.length; f++) {
    const d = inc.normals[f].dot(n);
    if (d < min) {
      min = d;
      incident = f;
    }
  }
  let poly = inc.hull.faces[incident].verts.map((i) => inc.verts[i].clone());
  const loop = ref.hull.faces[face].verts;
  const side = new Vector3();
  for (let i = 0; i < loop.length && poly.length; i++) {
    const va = ref.verts[loop[i]];
    side.subVectors(ref.verts[loop[(i + 1) % loop.length]], va).cross(n);
    poly = clipPolygon(poly, va, side);
  }
  const out: RawContact[] = [];
  for (const p of poly) {
    const s = n.dot(p) - ref.offsets[face];
    if (s <= margin) out.push({ point: p.addScaledVector(n, -s / 2), depth: -s });
  }
  return reduce(out, n);
}

export function reduce(points: RawContact[], n: Vector3): RawContact[] {
  if (points.length <= 4) return points;
  const area = (a: Vector3, b: Vector3, c: Vector3) => tmp.subVectors(b, a).cross(tmp2.subVectors(c, a)).dot(n);
  let i1 = 0;
  points.forEach((p, i) => p.depth > points[i1].depth && (i1 = i));
  const p1 = points[i1].point;
  let i2 = -1;
  let far = -1;
  points.forEach((p, i) => {
    const d = p.point.distanceToSquared(p1);
    if (d > far) {
      far = d;
      i2 = i;
    }
  });
  const p2 = points[i2].point;
  let i3 = -1;
  let big = 0;
  points.forEach((p, i) => {
    const a = Math.abs(area(p1, p2, p.point));
    if (a > big) {
      big = a;
      i3 = i;
    }
  });
  if (i3 < 0) return [points[i1], points[i2]];
  const p3 = points[i3].point;
  const ccw = area(p1, p2, p3) > 0;
  let i4 = -1;
  let worst = 0;
  points.forEach((p, i) => {
    if (i === i1 || i === i2 || i === i3) return;
    const s = ccw ? 1 : -1;
    const m = Math.max(-s * area(p1, p2, p.point), -s * area(p2, p3, p.point), -s * area(p3, p1, p.point));
    if (m > worst) {
      worst = m;
      i4 = i;
    }
  });
  return [points[i1], points[i2], points[i3], ...(i4 >= 0 ? [points[i4]] : [])];
}

export function hullHull(a: WorldHull, b: WorldHull, margin: number, preferA = false): Collision | null {
  const fa = faceQuery(a, b);
  if (fa.sep > margin) return null;
  const fb = faceQuery(b, a);
  if (fb.sep > margin) return null;
  const eq = edgeQuery(a, b);
  if (eq.sep > margin) return null;
  const faceBest = Math.max(fa.sep, fb.sep);
  const useEdge = preferA ? eq.sep > faceBest + 0.05 : eq.sep > 0.9 * faceBest + 0.0025;
  if (eq.ea >= 0 && useEdge) {
    const ea = a.hull.edges[eq.ea];
    const eb = b.hull.edges[eq.eb];
    closestSegments(a.verts[ea.a], a.verts[ea.b], b.verts[eb.a], b.verts[eb.b], ca, cb);
    return { normal: eq.normal, points: [{ point: ca.clone().add(cb).multiplyScalar(0.5), depth: -eq.sep }] };
  }
  if (preferA ? fb.sep > fa.sep + 0.05 : fb.sep > 0.98 * fa.sep + 0.0025) {
    const points = faceContact(b, fb.face, a, margin);
    return points.length ? { normal: b.normals[fb.face].clone().negate(), points } : null;
  }
  const points = faceContact(a, fa.face, b, margin);
  return points.length ? { normal: a.normals[fa.face].clone(), points } : null;
}

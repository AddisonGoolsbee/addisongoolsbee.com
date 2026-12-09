import { Vector3 } from "three";
import { applyTensor, type Body } from "./body";
import { invert3 } from "./mat3";
import type { RawContact } from "./collide";

export interface Contact {
  point: Vector3;
  depth: number;
  rA: Vector3;
  rB: Vector3;
  localA: Vector3;
  kn: number;
  kt1: number;
  kt2: number;
  jn: number;
  jt1: number;
  jt2: number;
  jp: number;
  approach: number;
  target: number;
}

export interface Manifold {
  key: string;
  a: Body;
  b: Body;
  normal: Vector3;
  t1: Vector3;
  t2: Vector3;
  contacts: Contact[];
  friction: number;
  restitution: number;
  fresh: boolean;
}

export const SOLVER = {
  slop: 0.004,
  baumgarte: 0.25,
  maxPush: 2,
  bounceThreshold: 0.6,
  match: 0.05,
};

const t = new Vector3();
const u = new Vector3();
const dv = new Vector3();
const va = new Vector3();
const vb = new Vector3();

function angularMass(body: Body, r: Vector3, n: Vector3) {
  if (!body.dynamic || body.sleeping) return 0;
  t.crossVectors(r, n);
  u.copy(t);
  applyTensor(body.invInertia, u);
  return t.dot(u);
}

export function buildManifold(
  key: string,
  a: Body,
  b: Body,
  normal: Vector3,
  raw: RawContact[],
  friction: number,
  restitution: number,
  previous: Manifold | undefined,
): Manifold {
  const t1 = new Vector3();
  if (Math.abs(normal.x) < 0.57) t1.set(0, normal.z, -normal.y).normalize();
  else t1.set(normal.z, 0, -normal.x).normalize();
  const t2 = new Vector3().crossVectors(normal, t1);
  const contacts = raw.map((c) => {
    const localA = c.point.clone().sub(a.position).applyQuaternion(a.quaternion.clone().invert());
    const contact: Contact = {
      point: c.point,
      depth: c.depth,
      rA: new Vector3(),
      rB: new Vector3(),
      localA,
      kn: 0,
      kt1: 0,
      kt2: 0,
      jn: 0,
      jt1: 0,
      jt2: 0,
      jp: 0,
      approach: 0,
      target: 0,
    };
    const old = previous?.contacts.find((p) => p.localA.distanceToSquared(localA) < SOLVER.match * SOLVER.match);
    if (old) {
      contact.jn = old.jn;
      const ot = new Vector3().addScaledVector(previous!.t1, old.jt1).addScaledVector(previous!.t2, old.jt2);
      contact.jt1 = ot.dot(t1);
      contact.jt2 = ot.dot(t2);
    }
    return contact;
  });
  return { key, a, b, normal, t1, t2, contacts, friction, restitution, fresh: !previous };
}

function relative(m: Manifold, c: Contact, out: Vector3) {
  m.a.pointVelocity(c.point, va);
  m.b.pointVelocity(c.point, vb);
  return out.subVectors(vb, va);
}

function apply(m: Manifold, c: Contact, impulse: Vector3) {
  const { a, b } = m;
  if (a.dynamic && !a.sleeping) {
    a.velocity.addScaledVector(impulse, -a.invMass);
    t.crossVectors(c.rA, impulse);
    a.angular.sub(applyTensor(a.invInertia, t));
  }
  if (b.dynamic && !b.sleeping) {
    b.velocity.addScaledVector(impulse, b.invMass);
    t.crossVectors(c.rB, impulse);
    b.angular.add(applyTensor(b.invInertia, t));
  }
}

export function prepare(manifolds: Manifold[], h: number) {
  for (const m of manifolds) {
    const ima = m.a.effectiveInvMass;
    const imb = m.b.effectiveInvMass;
    for (const c of m.contacts) {
      c.rA.subVectors(c.point, m.a.position);
      c.rB.subVectors(c.point, m.b.position);
      c.kn = 1 / (ima + imb + angularMass(m.a, c.rA, m.normal) + angularMass(m.b, c.rB, m.normal) || 1e30);
      c.kt1 = 1 / (ima + imb + angularMass(m.a, c.rA, m.t1) + angularMass(m.b, c.rB, m.t1) || 1e30);
      c.kt2 = 1 / (ima + imb + angularMass(m.a, c.rA, m.t2) + angularMass(m.b, c.rB, m.t2) || 1e30);
      c.approach = relative(m, c, dv).dot(m.normal);
      c.jp = 0;
      const touching = c.depth >= 0 || -c.approach * h > -c.depth;
      if (c.approach < -SOLVER.bounceThreshold && touching && m.restitution > 0) c.target = -m.restitution * c.approach;
      else c.target = c.depth < 0 ? c.depth / h : 0;
    }
  }
  for (const m of manifolds)
    for (const c of m.contacts) {
      dv.set(0, 0, 0).addScaledVector(m.normal, c.jn).addScaledVector(m.t1, c.jt1).addScaledVector(m.t2, c.jt2);
      apply(m, c, dv);
    }
}

export function solveVelocity(manifolds: Manifold[]) {
  for (const m of manifolds) {
    for (const c of m.contacts) {
      const rel = relative(m, c, dv);
      const vn = rel.dot(m.normal);
      const jn = Math.max(0, c.jn - (vn - c.target) * c.kn);
      const dn = jn - c.jn;
      c.jn = jn;
      if (dn !== 0) apply(m, c, u.copy(m.normal).multiplyScalar(dn));
      const limit = m.friction * c.jn;
      relative(m, c, dv);
      const j1 = clamp(c.jt1 - dv.dot(m.t1) * c.kt1, limit);
      const j2 = clamp(c.jt2 - dv.dot(m.t2) * c.kt2, limit);
      const d1 = j1 - c.jt1;
      const d2 = j2 - c.jt2;
      c.jt1 = j1;
      c.jt2 = j2;
      if (d1 !== 0 || d2 !== 0) apply(m, c, u.set(0, 0, 0).addScaledVector(m.t1, d1).addScaledVector(m.t2, d2));
    }
  }
}

const clamp = (x: number, limit: number) => (x > limit ? limit : x < -limit ? -limit : x);

function pseudoPoint(body: Body, r: Vector3, out: Vector3) {
  return out.crossVectors(body.pseudo.angular, r).add(body.pseudo.velocity);
}

export function solvePosition(manifolds: Manifold[], h: number) {
  for (const m of manifolds) {
    for (const c of m.contacts) {
      if (c.depth <= SOLVER.slop) continue;
      const target = Math.min(SOLVER.maxPush, (SOLVER.baumgarte * (c.depth - SOLVER.slop)) / h);
      const vn = pseudoPoint(m.b, c.rB, vb).sub(pseudoPoint(m.a, c.rA, va)).dot(m.normal);
      const jp = Math.max(0, c.jp + (target - vn) * c.kn);
      const d = jp - c.jp;
      c.jp = jp;
      if (d === 0) continue;
      const { a, b } = m;
      if (a.dynamic && !a.sleeping) {
        a.pseudo.velocity.addScaledVector(m.normal, -d * a.invMass);
        t.crossVectors(c.rA, m.normal).multiplyScalar(-d);
        a.pseudo.angular.add(applyTensor(a.invInertia, t));
      }
      if (b.dynamic && !b.sleeping) {
        b.pseudo.velocity.addScaledVector(m.normal, d * b.invMass);
        t.crossVectors(c.rB, m.normal).multiplyScalar(d);
        b.pseudo.angular.add(applyTensor(b.invInertia, t));
      }
    }
  }
}

export interface Spring {
  body: Body;
  local: Vector3;
  target: Vector3;
  frequency: number;
  damping: number;
  maxForce: number;
  impulse: Vector3;
}

const K = [0, 0, 0, 0, 0, 0, 0, 0, 0];
const r = new Vector3();
const e = new Vector3();
const col = new Vector3();

export function solveSpring(s: Spring, h: number, iterations: number) {
  const b = s.body;
  if (!b.dynamic) return;
  const omega = 2 * Math.PI * s.frequency;
  const k = b.mass * omega * omega;
  const d = 2 * b.mass * s.damping * omega;
  const gamma = 1 / (h * (d + h * k));
  const beta = h * k * gamma;
  r.copy(s.local).applyQuaternion(b.quaternion);
  for (let i = 0; i < 3; i++) {
    e.set(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
    col.crossVectors(r, e);
    applyTensor(b.invInertia, col);
    col.cross(r);
    K[i] = col.x + (i === 0 ? b.invMass + gamma : 0);
    K[3 + i] = col.y + (i === 1 ? b.invMass + gamma : 0);
    K[6 + i] = col.z + (i === 2 ? b.invMass + gamma : 0);
  }
  const inv = invert3(K);
  const C = new Vector3().copy(b.position).add(r).sub(s.target).multiplyScalar(beta);
  s.impulse.set(0, 0, 0);
  const max = s.maxForce * h;
  for (let it = 0; it < iterations; it++) {
    const cdot = new Vector3().crossVectors(b.angular, r).add(b.velocity);
    const rhs = cdot.add(C).addScaledVector(s.impulse, gamma).negate();
    const lambda = applyTensor(inv, rhs);
    const old = s.impulse.clone();
    s.impulse.add(lambda);
    if (s.impulse.length() > max) s.impulse.setLength(max);
    lambda.subVectors(s.impulse, old);
    b.velocity.addScaledVector(lambda, b.invMass);
    b.angular.add(applyTensor(b.invInertia, new Vector3().crossVectors(r, lambda)));
  }
}

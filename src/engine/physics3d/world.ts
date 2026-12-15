import { Object3D, Quaternion, Vector3 } from "three";
import { Body, type BodyOptions } from "./body";
import { bodyHull, hullHull, reduce, roundedPair, segment, segmentHull, type Collision, type WorldHull } from "./collide";
import { gravityAt, zoneAt, type Zone } from "./gravity";
import { rayBox, rayCapsule, rayHull, raySphere } from "./raycast";
import { buildManifold, prepare, solvePosition, solveSpring, solveVelocity, type Manifold, type Spring } from "./solver";
import { sphere } from "./shapes";
import { triangleScratch, TriMesh } from "./terrain";

export interface WorldOptions {
  gravity?: Zone[];
  step?: number;
  substeps?: number;
  iterations?: number;
  maxSteps?: number;
}

export interface RayHit {
  body: Body | null;
  mesh: TriMesh | null;
  point: Vector3;
  normal: Vector3;
  distance: number;
}

export interface Impact {
  a: Body;
  b: Body;
  speed: number;
  point: Vector3;
}

interface Binding {
  body: Body;
  object: Object3D;
  offset: Vector3 | null;
}

export const SLEEP = { linear: 0.12, angular: 0.25, time: 0.5 };
const MAX_SPEED = 60;
const MAX_SPIN = 50;

export class World {
  readonly bodies: Body[] = [];
  readonly meshes: { mesh: TriMesh; body: Body }[] = [];
  readonly springs = new Set<Spring>();
  zones: Zone[];
  readonly fixed: number;
  readonly substeps: number;
  iterations: number;
  readonly maxSteps: number;
  steps = 0;
  alpha = 0;
  private accumulator = 0;
  private stamp = 0;
  private manifolds = new Map<string, Manifold>();
  private active: Manifold[] = [];
  private stepListeners = new Set<(h: number) => void>();
  private stepEndListeners = new Set<(h: number) => void>();
  private impactListeners = new Set<(impact: Impact) => void>();
  private clearListeners = new Set<() => void>();
  private bindings: Binding[] = [];
  private noSleep = new Set<Body>();
  private ignored = new Set<string>();
  private triangle = triangleScratch();
  private gravity = new Vector3();
  private probe = new Body({ shape: sphere(0.1), kind: "kinematic" });

  constructor(o: WorldOptions = {}) {
    this.zones = o.gravity ?? [];
    this.fixed = o.step ?? 1 / 60;
    this.substeps = o.substeps ?? 2;
    this.iterations = o.iterations ?? 8;
    this.maxSteps = o.maxSteps ?? 4;
  }

  add(body: Body | BodyOptions) {
    const b = body instanceof Body ? body : new Body(body);
    this.bodies.push(b);
    return b;
  }

  remove(body: Body) {
    const i = this.bodies.indexOf(body);
    if (i < 0) return;
    this.bodies.splice(i, 1);
    for (const [key, m] of this.manifolds) {
      if (m.a !== body && m.b !== body) continue;
      (m.a === body ? m.b : m.a).wake();
      this.manifolds.delete(key);
    }
    this.active = this.active.filter((m) => m.a !== body && m.b !== body);
    this.bindings = this.bindings.filter((b) => b.body !== body);
    for (const s of this.springs) if (s.body === body) this.springs.delete(s);
    this.noSleep.delete(body);
  }

  addMesh(mesh: TriMesh) {
    const body = new Body({ shape: sphere(0), kind: "static", friction: mesh.friction, restitution: mesh.restitution });
    this.meshes.push({ mesh, body });
    return mesh;
  }

  removeMesh(mesh: TriMesh) {
    const i = this.meshes.findIndex((m) => m.mesh === mesh);
    if (i < 0) return;
    const { body } = this.meshes[i];
    this.meshes.splice(i, 1);
    for (const [key, m] of this.manifolds) if (m.a === body) this.manifolds.delete(key);
  }

  keepAwake(body: Body, on = true) {
    if (on) {
      this.noSleep.add(body);
      body.wake();
    } else this.noSleep.delete(body);
  }

  ignorePair(a: Body, b: Body, on = true) {
    const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
    if (on) this.ignored.add(key);
    else this.ignored.delete(key);
  }

  bind(body: Body, object: Object3D, offset?: Vector3) {
    this.bindings.push({ body, object, offset: offset ?? null });
  }

  objectsOf(body: Body) {
    return this.bindings.filter((b) => b.body === body).map((b) => b.object);
  }

  onClear(fn: () => void) {
    this.clearListeners.add(fn);
    return () => this.clearListeners.delete(fn);
  }

  unbind(object: Object3D) {
    this.bindings = this.bindings.filter((b) => b.object !== object);
  }

  sync() {
    const q = new Quaternion();
    for (const { body, object, offset } of this.bindings) {
      body.interpolate(this.alpha, object.position, q);
      object.quaternion.copy(q);
      if (offset) object.position.add(offset.clone().applyQuaternion(q));
    }
  }

  onStep(fn: (h: number) => void) {
    this.stepListeners.add(fn);
    return () => this.stepListeners.delete(fn);
  }

  onStepEnd(fn: (h: number) => void) {
    this.stepEndListeners.add(fn);
    return () => this.stepEndListeners.delete(fn);
  }

  onImpact(fn: (impact: Impact) => void) {
    this.impactListeners.add(fn);
    return () => this.impactListeners.delete(fn);
  }

  gravityAt(p: Vector3, out = new Vector3()) {
    return gravityAt(this.zones, p, out);
  }

  zoneAt(p: Vector3) {
    return zoneAt(this.zones, p);
  }

  contacts(body: Body) {
    return this.active.filter((m) => m.a === body || m.b === body);
  }

  get awake() {
    return this.bodies.filter((b) => b.dynamic && !b.sleeping).length;
  }

  step(dt: number) {
    this.accumulator += Math.min(dt, this.fixed * this.maxSteps);
    let n = 0;
    while (this.accumulator >= this.fixed && n < this.maxSteps) {
      this.fixedStep();
      this.accumulator -= this.fixed;
      n++;
    }
    if (n === this.maxSteps) this.accumulator = Math.min(this.accumulator, this.fixed);
    this.alpha = this.accumulator / this.fixed;
    return n;
  }

  fixedStep() {
    for (const b of this.bodies) {
      b.previous.position.copy(b.position);
      b.previous.quaternion.copy(b.quaternion);
    }
    for (const fn of this.stepListeners) fn(this.fixed);
    const h = this.fixed / this.substeps;
    for (let i = 0; i < this.substeps; i++) this.substep(h, i === 0);
    for (const fn of this.stepEndListeners) fn(this.fixed);
    for (const b of this.bodies) {
      b.force.set(0, 0, 0);
      b.torque.set(0, 0, 0);
    }
    this.steps++;
  }

  private substep(h: number, first: boolean) {
    this.stamp++;
    const g = this.gravity;
    for (const b of this.bodies) {
      if (!b.dynamic || b.sleeping) continue;
      this.gravityAt(b.position, g);
      b.velocity.addScaledVector(g, h * b.gravityScale).addScaledVector(b.force, h * b.invMass);
      if (b.torque.lengthSq() > 0) {
        const w = b.torque.clone();
        b.angular.addScaledVector(applyInv(b, w), h);
      }
      b.velocity.multiplyScalar(1 / (1 + h * b.linearDamping));
      b.angular.multiplyScalar(1 / (1 + h * b.angularDamping));
    }
    const manifolds = this.collide(h, first);
    this.wakeIslands(manifolds);
    prepare(manifolds, h);
    for (const s of this.springs) {
      s.body.wake();
      solveSpring(s, h, 4);
    }
    for (let i = 0; i < this.iterations; i++) solveVelocity(manifolds);
    for (let i = 0; i < 4; i++) solvePosition(manifolds, h);
    for (const b of this.bodies) {
      if (b.kind === "static" || b.sleeping) continue;
      if (b.velocity.lengthSq() > MAX_SPEED * MAX_SPEED) b.velocity.setLength(MAX_SPEED);
      if (b.angular.lengthSq() > MAX_SPIN * MAX_SPIN) b.angular.setLength(MAX_SPIN);
      b.position.addScaledVector(b.velocity, h).addScaledVector(b.pseudo.velocity, h);
      integrateRotation(b, h);
      b.pseudo.velocity.set(0, 0, 0);
      b.pseudo.angular.set(0, 0, 0);
      b.updateInertia();
    }
    this.sleepIslands(manifolds, h);
  }

  private aabb(b: Body, margin: number) {
    const s = b.shape;
    if (s.type === "hull") {
      const wh = bodyHull(b, this.stamp);
      b.min.set(Infinity, Infinity, Infinity);
      b.max.set(-Infinity, -Infinity, -Infinity);
      for (const v of wh.verts) {
        b.min.min(v);
        b.max.max(v);
      }
    } else if (s.type === "capsule") {
      segment(b, P0, P1);
      b.min.copy(P0).min(P1).subScalar(s.radius);
      b.max.copy(P0).max(P1).addScalar(s.radius);
    } else {
      b.min.copy(b.position).subScalar(s.radius);
      b.max.copy(b.position).addScalar(s.radius);
    }
    b.min.subScalar(margin);
    b.max.addScalar(margin);
  }

  private collide(h: number, first: boolean) {
    const margin = (b: Body) => 0.01 + Math.min(0.5, (b.velocity.length() + b.angular.length() * b.radius) * h);
    for (const b of this.bodies) this.aabb(b, b.kind === "static" ? 0 : margin(b));
    const sorted = this.bodies.slice().sort((p, q) => p.min.x - q.min.x);
    const next = new Map<string, Manifold>();
    const list: Manifold[] = [];
    const add = (key: string, a: Body, b: Body, c: Collision | null) => {
      if (!c || !c.points.length) return;
      const previous = this.manifolds.get(key);
      const m = buildManifold(
        key,
        a,
        b,
        c.normal,
        c.points,
        Math.sqrt(a.friction * b.friction),
        Math.max(a.restitution, b.restitution),
        previous,
      );
      next.set(key, m);
      list.push(m);
    };
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j];
        if (b.min.x > a.max.x) break;
        if (b.min.y > a.max.y || b.max.y < a.min.y || b.min.z > a.max.z || b.max.z < a.min.z) continue;
        if (!(a.group & b.mask) || !(b.group & a.mask)) continue;
        if (!a.dynamic && !b.dynamic) continue;
        if (!a.moving && !b.moving) continue;
        if ((a.touch === "loose" && !loose(b)) || (b.touch === "loose" && !loose(a))) continue;
        const [p, q] = a.id < b.id ? [a, b] : [b, a];
        const key = `${p.id}:${q.id}`;
        if (this.ignored.has(key)) continue;
        add(key, p, q, this.pair(p, q, Math.max(margin(p), margin(q))));
      }
    }
    for (const { mesh, body: ground } of this.meshes) {
      for (const b of this.bodies) {
        if (!b.dynamic || b.sleeping || b.touch === "loose") continue;
        const m = margin(b);
        const clusters: Collision[] = [];
        mesh.query(b.min, b.max, (t) => {
          const c = this.triangleContact(this.triangle.load(mesh, t), b, m);
          if (!c) return;
          const same = clusters.find((k) => k.normal.dot(c.normal) > 0.995);
          if (!same) return clusters.push(c);
          for (const p of c.points) if (!same.points.some((q) => q.point.distanceToSquared(p.point) < 1e-6)) same.points.push(p);
        });
        for (const c of clusters) {
          const n = c.normal;
          add(`${ground.id}:${b.id}:${Math.round(n.x * 12)},${Math.round(n.y * 12)},${Math.round(n.z * 12)}`, ground, b, {
            normal: n,
            points: reduce(c.points, n),
          });
        }
      }
    }
    if (first) {
      for (const m of list) {
        if (!m.fresh) continue;
        let speed = 0;
        const point = new Vector3();
        for (const c of m.contacts) {
          const v = -m.b.pointVelocity(c.point).sub(m.a.pointVelocity(c.point)).dot(m.normal);
          if (v > speed) {
            speed = v;
            point.copy(c.point);
          }
        }
        if (speed > 0.8) for (const fn of this.impactListeners) fn({ a: m.a, b: m.b, speed, point });
      }
    }
    this.manifolds = next;
    this.active = list;
    return list;
  }

  private pair(a: Body, b: Body, margin: number): Collision | null {
    const sa = a.shape;
    const sb = b.shape;
    if (sa.type !== "hull" && sb.type !== "hull") {
      segment(a, P0, P1);
      segment(b, Q0, Q1);
      return roundedPair(P0, P1, sa.radius, Q0, Q1, sb.radius, margin);
    }
    if (sa.type === "hull" && sb.type === "hull") return hullHull(bodyHull(a, this.stamp), bodyHull(b, this.stamp), margin);
    if (sa.type === "hull" && sb.type !== "hull") {
      segment(b, Q0, Q1);
      return segmentHull(bodyHull(a, this.stamp), Q0, Q1, sb.radius, margin, false);
    }
    if (sa.type !== "hull" && sb.type === "hull") {
      segment(a, P0, P1);
      const c = segmentHull(bodyHull(b, this.stamp), P0, P1, sa.radius, margin, false);
      if (c) c.normal.negate();
      return c;
    }
    return null;
  }

  private triangleContact(tri: WorldHull, b: Body, margin: number) {
    const s = b.shape;
    if (s.type === "hull") return hullHull(tri, bodyHull(b, this.stamp), margin, true);
    segment(b, Q0, Q1);
    return segmentHull(tri, Q0, Q1, s.radius, margin, true);
  }

  private wakeIslands(manifolds: Manifold[]) {
    for (const m of manifolds) {
      const { a, b } = m;
      if (a.sleeping && b.moving && energetic(b)) a.wake();
      if (b.sleeping && a.moving && energetic(a)) b.wake();
    }
  }

  private sleepIslands(manifolds: Manifold[], h: number) {
    const index = new Map<Body, number>();
    const dyn = this.bodies.filter((b) => b.dynamic);
    dyn.forEach((b, i) => index.set(b, i));
    const parent = dyn.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (const m of manifolds) {
      const ia = index.get(m.a);
      const ib = index.get(m.b);
      if (ia !== undefined && ib !== undefined) parent[find(ia)] = find(ib);
    }
    const restless = new Set<number>();
    dyn.forEach((b, i) => {
      if (b.sleeping) return;
      if (energetic(b) || this.noSleep.has(b) || b.held) b.sleepTimer = 0;
      else b.sleepTimer += h;
      if (b.sleepTimer < SLEEP.time) restless.add(find(i));
    });
    dyn.forEach((b, i) => {
      if (!b.sleeping && !restless.has(find(i))) b.sleep();
    });
  }

  raycast(origin: Vector3, dir: Vector3, max = 100, filter?: (b: Body) => boolean): RayHit | null {
    this.refresh();
    let best: RayHit | null = null;
    for (const b of this.bodies) {
      if (!b.query || (filter && !filter(b))) continue;
      if (!rayBox(origin, dir, b.min, b.max, best ? best.distance : max)) continue;
      const s = b.shape;
      let t: number | null = null;
      let normal: Vector3 | null = null;
      if (s.type === "hull") {
        const hit = rayHull(origin, dir, bodyHull(b, this.stamp), best ? best.distance : max);
        if (hit) {
          t = hit.distance;
          normal = hit.normal;
        }
      } else {
        segment(b, P0, P1);
        t = s.type === "sphere" ? raySphere(origin, dir, b.position, s.radius) : rayCapsule(origin, dir, P0, P1, s.radius);
        if (t !== null) {
          const point = origin.clone().addScaledVector(dir, t);
          const axis = P1.clone().sub(P0);
          const k = axis.lengthSq() > 1e-12 ? Math.min(1, Math.max(0, point.clone().sub(P0).dot(axis) / axis.lengthSq())) : 0;
          normal = point.sub(P0.clone().addScaledVector(axis, k)).normalize();
        }
      }
      if (t === null || t > max || (best && t >= best.distance)) continue;
      best = { body: b, mesh: null, point: origin.clone().addScaledVector(dir, t), normal: normal!, distance: t };
    }
    for (const { mesh } of this.meshes) {
      const hit = mesh.raycast(origin, dir, best ? best.distance : max);
      if (hit && (!best || hit.distance < best.distance))
        best = { body: null, mesh, point: hit.point, normal: hit.normal, distance: hit.distance };
    }
    return best;
  }

  clearance(point: Vector3, radius: number, filter?: (b: Body) => boolean, out = new Vector3()) {
    this.refresh();
    const probe = this.probe;
    if (probe.radius !== radius) probe.reshape(sphere(radius));
    out.copy(point);
    for (let pass = 0; pass < 3; pass++) {
      probe.position.copy(out);
      this.aabb(probe, 0);
      PUSH.set(0, 0, 0);
      for (const b of this.bodies) {
        if (!b.query || b.touch === "loose" || (filter && !filter(b))) continue;
        if (b.min.x > probe.max.x || b.max.x < probe.min.x || b.min.y > probe.max.y || b.max.y < probe.min.y || b.min.z > probe.max.z || b.max.z < probe.min.z) continue;
        deepest(this.pair(b, probe, 0));
      }
      for (const m of this.meshes) {
        this.probing = m.mesh;
        m.mesh.query(probe.min, probe.max, this.touchTriangle);
      }
      if (PUSH.lengthSq() < 1e-10) break;
      out.add(PUSH);
    }
    return out;
  }

  private probing: TriMesh | null = null;
  private readonly touchTriangle = (t: number) => deepest(this.triangleContact(this.triangle.load(this.probing!, t), this.probe, 0));

  refresh() {
    this.stamp++;
    for (const b of this.bodies) this.aabb(b, 0);
  }

  clear() {
    for (const fn of [...this.clearListeners]) fn();
    this.clearListeners.clear();
    this.bodies.length = 0;
    this.meshes.length = 0;
    this.springs.clear();
    this.manifolds.clear();
    this.active = [];
    this.bindings = [];
    this.stepListeners.clear();
    this.stepEndListeners.clear();
    this.impactListeners.clear();
    this.noSleep.clear();
    this.ignored.clear();
  }
}

const PUSH = new Vector3();

function deepest(c: Collision | null) {
  if (!c) return;
  let depth = 0;
  for (const p of c.points) depth = Math.max(depth, p.depth);
  if (depth > 1e-5) PUSH.addScaledVector(c.normal, depth);
}
const loose = (b: Body) => b.dynamic && !b.held && b.touch === "all";
const P0 = new Vector3();
const P1 = new Vector3();
const Q0 = new Vector3();
const Q1 = new Vector3();

function energetic(b: Body) {
  if (b.kind === "kinematic") return b.velocity.lengthSq() > 1e-6 || b.angular.lengthSq() > 1e-6;
  return b.velocity.lengthSq() > SLEEP.linear * SLEEP.linear || b.angular.lengthSq() > SLEEP.angular * SLEEP.angular;
}

function applyInv(b: Body, v: Vector3) {
  const m = b.invInertia;
  return v.set(m[0] * v.x + m[1] * v.y + m[2] * v.z, m[3] * v.x + m[4] * v.y + m[5] * v.z, m[6] * v.x + m[7] * v.y + m[8] * v.z);
}

const spin = new Quaternion();

function integrateRotation(b: Body, h: number) {
  const wx = b.angular.x + b.pseudo.angular.x;
  const wy = b.angular.y + b.pseudo.angular.y;
  const wz = b.angular.z + b.pseudo.angular.z;
  if (wx === 0 && wy === 0 && wz === 0) return;
  const q = b.quaternion;
  spin.set(wx, wy, wz, 0).multiply(q);
  q.set(q.x + 0.5 * h * spin.x, q.y + 0.5 * h * spin.y, q.z + 0.5 * h * spin.z, q.w + 0.5 * h * spin.w).normalize();
}

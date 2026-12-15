import { Matrix4, Quaternion, Vector3 } from "three";
import { HAND, holdProp } from "../hand";
import { REACH } from "../reach";
import type { Body } from "./body";
import { frameQuaternion } from "./controller";
import type { Spring } from "./solver";
import type { World } from "./world";

export const GRAB = {
  frequency: 4.2,
  damping: 0.55,
  maxForce: 900,
  hold: 0.6,
  read: 0.45,
  readDrop: 0.08,
  flat: 0.25,
  steady: 0.3,
  turnRate: 12,
  settle: 0.2,
  lower: 1.2,
  heldDamping: 4,
  arm: 8,
  throwSpeed: 13,
  lift: 0.12,
  lead: 10,
  spin: 0.25,
};

const Y = new Vector3(0, 1, 0);
const flat = new Vector3();
const up = new Vector3();
const right = new Vector3();
const lift = new Vector3();
const frame = new Quaternion();
const goal = new Quaternion();
const error = new Quaternion();
const point = new Vector3();
const spin = new Vector3();
const view = new Quaternion();
const basis = new Matrix4();
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

function readingPose(body: Body, eye: Vector3, out: Quaternion) {
  if (body.shape.type !== "hull") return false;
  const lo = new Vector3(Infinity, Infinity, Infinity);
  const hi = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const v of body.shape.hull.verts) {
    lo.min(v);
    hi.max(v);
  }
  const size = hi.sub(lo).toArray();
  const order = [0, 1, 2].sort((a, b) => size[a] - size[b]);
  if (size[order[0]] > GRAB.flat * size[order[1]]) return false;
  const inverse = body.quaternion.clone().invert();
  const toEye = eye.clone().sub(body.position).applyQuaternion(inverse);
  const worldUp = Y.clone().applyQuaternion(inverse);
  const face = AXES[order[0]].clone().multiplyScalar(Math.sign(toEye.getComponent(order[0])) || 1);
  const long = AXES[order[2]].clone().multiplyScalar(Math.sign(worldUp.getComponent(order[2])) || 1);
  basis.makeBasis(new Vector3().crossVectors(long, face), long, face).transpose();
  out.setFromRotationMatrix(basis);
  return true;
}

export interface HoldPose {
  upright?: boolean;
  centre?: boolean;
}

export class Grabber {
  held: Body | null = null;
  private pose: HoldPose = {};
  distance = GRAB.hold;
  private spring: Spring | null = null;
  private damping = 0;
  private eye = new Vector3();
  private dir = new Vector3(0, 0, -1);
  private heading = new Vector3(0, 0, -1);
  private relative = new Quaternion();
  private reading = false;
  private placing: Vector3 | null = null;
  private listeners = new Set<(body: Body | null) => void>();

  constructor(
    readonly world: World,
    readonly owner: Body,
  ) {
    world.onStep((h) => this.steady(h));
    world.onClear(() => this.release());
  }

  onChange(fn: (body: Body | null) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get placingDown() {
    return !!this.placing;
  }

  reaches(body: Body, eye: Vector3) {
    return body.dynamic && body.grabbable && eye.distanceTo(body.position) - body.radius <= REACH;
  }

  grab(body: Body, at: Vector3, eye: Vector3, pose: HoldPose = {}) {
    if (!this.reaches(body, eye)) return false;
    this.release();
    this.spring = {
      body,
      local: new Vector3(),
      target: body.position.clone(),
      frequency: GRAB.frequency,
      damping: GRAB.damping,
      maxForce: GRAB.maxForce,
      impulse: new Vector3(),
    };
    this.world.springs.add(this.spring);
    this.held = body;
    this.pose = pose;
    this.eye.copy(eye);
    this.dir.subVectors(at, eye).normalize();
    this.face();
    this.reading = readingPose(body, eye, this.relative);
    this.distance = this.reading ? GRAB.read : GRAB.hold + body.radius;
    if (!this.reading) this.relative.copy(frame).invert().multiply(body.quaternion);
    if (!this.reading && pose.upright) this.relative.set(0, this.relative.y, 0, this.relative.w).normalize();
    this.damping = body.angularDamping;
    body.angularDamping = GRAB.heldDamping;
    body.held = true;
    this.world.ignorePair(this.owner, body);
    holdProp(this.world.objectsOf(body), true);
    body.wake();
    this.emit();
    return true;
  }

  aim(eye: Vector3, dir: Vector3) {
    this.eye.copy(eye);
    this.dir.copy(dir).normalize();
    const s = this.spring;
    if (!s) return;
    if (eye.distanceTo(s.body.position) - s.body.radius > REACH + 0.5) {
      this.release();
      return;
    }
    if (this.placing) return;
    this.face();
    right.crossVectors(this.dir, up);
    if (right.lengthSq() < 1e-6) right.crossVectors(this.heading, up);
    right.normalize();
    lift.crossVectors(right, this.dir);
    s.target.copy(eye).addScaledVector(this.dir, this.distance);
    if (this.reading) s.target.addScaledVector(lift, -GRAB.readDrop);
    else s.target.addScaledVector(right, this.pose.centre ? 0 : HAND.side * this.distance).addScaledVector(lift, -HAND.drop * this.distance);
  }

  place() {
    const s = this.spring;
    const body = this.held;
    if (!s || !body) return false;
    this.face();
    const below = this.world.raycast(s.target, flat.copy(up).negate(), 3, (b) => b !== body && b !== this.owner);
    if (!below) return false;
    const height = point.copy(s.local).applyQuaternion(body.quaternion).add(body.position).dot(up) - lowest(body, up);
    this.placing = below.point.clone().addScaledVector(up, height + 0.01);
    return true;
  }

  release() {
    const body = this.held;
    if (!body || !this.spring) return null;
    this.world.springs.delete(this.spring);
    body.angularDamping = this.damping;
    body.held = false;
    this.world.ignorePair(this.owner, body, false);
    holdProp(this.world.objectsOf(body), false);
    body.wake();
    this.spring = null;
    this.held = null;
    this.placing = null;
    this.emit();
    return body;
  }

  speed(body: Body) {
    return (GRAB.throwSpeed * GRAB.arm) / (GRAB.arm + body.mass);
  }

  launch(dir: Vector3, lift: Vector3, out = new Vector3()) {
    const body = this.held;
    if (!body) return out.set(0, 0, 0);
    out.copy(this.eye).addScaledVector(dir, this.distance + GRAB.lead).sub(body.position).normalize();
    return out.addScaledVector(lift, GRAB.lift).normalize().multiplyScalar(this.speed(body));
  }

  throw(dir: Vector3, lift: Vector3, velocity?: Vector3) {
    const v = velocity ? velocity.clone() : this.launch(dir, lift);
    const body = this.release();
    if (!body) return null;
    body.velocity.copy(v);
    body.angular.multiplyScalar(GRAB.spin);
    return body;
  }

  private face() {
    up.copy(Y).applyQuaternion(this.owner.quaternion);
    flat.copy(this.dir).addScaledVector(up, -this.dir.dot(up));
    if (flat.lengthSq() > 0.04) this.heading.copy(flat).normalize();
    else this.heading.projectOnPlane(up).normalize();
    frameQuaternion(up, this.heading, frame);
    if (!this.reading) return;
    right.crossVectors(this.dir, up);
    if (right.lengthSq() < 1e-6) right.crossVectors(this.heading, up);
    lift.crossVectors(right.normalize(), this.dir);
    frameQuaternion(lift, this.dir, view);
  }

  private steady(h: number) {
    const body = this.held;
    const s = this.spring;
    if (!body || !s) return;
    if (this.placing) {
      const left = point.subVectors(this.placing, s.target);
      if (left.length() > GRAB.lower * h) left.setLength(GRAB.lower * h);
      s.target.add(left);
      if (body.velocity.length() < GRAB.settle && (this.world.contacts(body).length > 0 || s.target.distanceTo(this.placing) < 1e-6)) {
        body.velocity.set(0, 0, 0);
        body.angular.set(0, 0, 0);
        this.release();
        return;
      }
    }
    this.face();
    goal.copy(this.reading ? view : frame).multiply(this.relative);
    error.copy(goal).multiply(body.quaternion.clone().invert());
    if (error.w < 0) error.set(-error.x, -error.y, -error.z, -error.w);
    const sin = Math.sqrt(Math.max(0, 1 - error.w * error.w));
    if (sin < 1e-6) spin.set(0, 0, 0);
    else spin.set(error.x / sin, error.y / sin, error.z / sin).multiplyScalar(2 * Math.atan2(sin, error.w) * GRAB.turnRate);
    body.angular.lerp(spin, GRAB.steady);
  }

  private emit() {
    for (const fn of this.listeners) fn(this.held);
  }
}

function lowest(body: Body, dir: Vector3) {
  const s = body.shape;
  if (s.type === "sphere") return body.position.dot(dir) - s.radius;
  if (s.type === "capsule") return body.position.dot(dir) - Math.abs(point.set(0, s.half, 0).applyQuaternion(body.quaternion).dot(dir)) - s.radius;
  let min = Infinity;
  for (const v of s.hull.verts) min = Math.min(min, point.copy(v).applyQuaternion(body.quaternion).add(body.position).dot(dir));
  return min;
}

import { Vector3 } from "three";
import type { Body } from "./body";
import type { Spring } from "./solver";
import type { World } from "./world";

export const GRAB = {
  frequency: 4.2,
  damping: 0.55,
  maxForce: 900,
  near: 1.1,
  far: 2.6,
  heldDamping: 4,
  throwImpulse: 16,
  throwSpeed: 13,
  lift: 0.12,
};

export class Grabber {
  held: Body | null = null;
  distance = 0;
  private spring: Spring | null = null;
  private damping = 0;
  private listeners = new Set<(body: Body | null) => void>();

  constructor(
    readonly world: World,
    readonly owner?: Body,
  ) {}

  onChange(fn: (body: Body | null) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  grab(body: Body, point: Vector3, eye: Vector3) {
    if (!body.dynamic || !body.grabbable) return false;
    this.release();
    const local = point.clone().sub(body.position).applyQuaternion(body.quaternion.clone().invert());
    this.spring = {
      body,
      local,
      target: point.clone(),
      frequency: GRAB.frequency,
      damping: GRAB.damping,
      maxForce: GRAB.maxForce,
      impulse: new Vector3(),
    };
    this.world.springs.add(this.spring);
    this.held = body;
    this.distance = Math.min(GRAB.far, Math.max(GRAB.near, point.distanceTo(eye)));
    this.damping = body.angularDamping;
    body.angularDamping = GRAB.heldDamping;
    body.held = true;
    if (this.owner) this.world.ignorePair(this.owner, body);
    body.wake();
    this.emit();
    return true;
  }

  aim(eye: Vector3, dir: Vector3) {
    if (this.spring) this.spring.target.copy(eye).addScaledVector(dir, this.distance);
  }

  release() {
    const body = this.held;
    if (!body || !this.spring) return null;
    this.world.springs.delete(this.spring);
    body.angularDamping = this.damping;
    body.held = false;
    if (this.owner) this.world.ignorePair(this.owner, body, false);
    body.wake();
    this.spring = null;
    this.held = null;
    this.emit();
    return body;
  }

  throw(dir: Vector3, up: Vector3) {
    const body = this.release();
    if (!body) return null;
    const speed = Math.min(GRAB.throwSpeed, GRAB.throwImpulse / body.mass);
    body.velocity.addScaledVector(dir.clone().addScaledVector(up, GRAB.lift).normalize(), speed);
    return body;
  }

  private emit() {
    for (const fn of this.listeners) fn(this.held);
  }
}

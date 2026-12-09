import { Quaternion, Vector3 } from "three";
import { Body } from "./body";
import { capsule } from "./shapes";
import type { RayHit, World } from "./world";

export interface ControllerOptions {
  position: Vector3;
  up?: Vector3;
  forward?: Vector3;
  radius?: number;
  height?: number;
  step?: number;
  eye?: number;
  mass?: number;
  speed?: number;
  run?: number;
  jump?: number;
  slope?: number;
  accel?: number;
  air?: number;
  turn?: number;
}

export interface MoveInput {
  x: number;
  z: number;
  run: boolean;
  jump: boolean;
}

export const CHARACTER = {
  radius: 0.3,
  height: 1.75,
  step: 0.38,
  eye: 1.62,
  mass: 60,
  speed: 4.2,
  run: 7,
  jump: 5.2,
  slope: (50 * Math.PI) / 180,
  accel: 45,
  air: 7,
  turn: 7,
  snap: 0.3,
  stiffness: 18,
  damping: 0.8,
  coyote: 0.12,
  buffer: 0.14,
};

const Y = new Vector3(0, 1, 0);
const NEG_Z = new Vector3(0, 0, -1);
const tmp = new Vector3();
const tmp2 = new Vector3();
const g = new Vector3();
const turnQ = new Quaternion();

export function frameQuaternion(up: Vector3, forward: Vector3, out = new Quaternion()) {
  const right = tmp.crossVectors(forward, up).normalize();
  const back = tmp2.crossVectors(right, up).normalize();
  const m = [right.x, up.x, back.x, right.y, up.y, back.y, right.z, up.z, back.z];
  const trace = m[0] + m[4] + m[8];
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    out.set((m[7] - m[5]) * s, (m[2] - m[6]) * s, (m[3] - m[1]) * s, 0.25 / s);
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]);
    out.set(0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s);
  } else if (m[4] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]);
    out.set((m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s, (m[2] - m[6]) / s);
  } else {
    const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]);
    out.set((m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s, (m[3] - m[1]) / s);
  }
  return out.normalize();
}

export class CharacterController {
  readonly body: Body;
  readonly up: Vector3;
  readonly forward: Vector3;
  readonly o: Required<Omit<ControllerOptions, "position" | "up" | "forward">>;
  readonly ride: number;
  input: MoveInput = { x: 0, z: 0, run: false, jump: false };
  yaw = 0;
  grounded = false;
  ground: RayHit | null = null;
  jumps = 0;
  landed = 0;
  airTime = 0;
  private coyote = 0;
  private buffer = 0;
  private jumpTimer = 0;
  private flying = 0;
  private wasJump = false;
  private cut = false;
  private ignore = new Set<Body>();
  private off: () => void;

  constructor(
    readonly world: World,
    o: ControllerOptions,
  ) {
    this.o = {
      radius: o.radius ?? CHARACTER.radius,
      height: o.height ?? CHARACTER.height,
      step: o.step ?? CHARACTER.step,
      eye: o.eye ?? CHARACTER.eye,
      mass: o.mass ?? CHARACTER.mass,
      speed: o.speed ?? CHARACTER.speed,
      run: o.run ?? CHARACTER.run,
      jump: o.jump ?? CHARACTER.jump,
      slope: o.slope ?? CHARACTER.slope,
      accel: o.accel ?? CHARACTER.accel,
      air: o.air ?? CHARACTER.air,
      turn: o.turn ?? CHARACTER.turn,
    };
    const length = this.o.height - this.o.step;
    this.ride = this.o.step + length / 2;
    this.up = (o.up ?? Y).clone().normalize();
    this.forward = (o.forward ?? NEG_Z).clone().projectOnPlane(this.up).normalize();
    this.body = world.add({
      shape: capsule(this.o.radius, length),
      position: o.position.clone().addScaledVector(this.up, this.ride),
      quaternion: frameQuaternion(this.up, this.forward),
      mass: this.o.mass,
      fixedRotation: true,
      friction: 0,
      restitution: 0,
      linearDamping: 0,
      angularDamping: 0,
      grabbable: false,
      name: "character",
    });
    world.keepAwake(this.body);
    this.off = world.onStep((h) => this.step(h));
  }

  get feet() {
    return this.body.position.clone().addScaledVector(this.up, -this.ride);
  }

  setIgnored(body: Body, on: boolean) {
    if (on) this.ignore.add(body);
    else this.ignore.delete(body);
  }

  heading(out = new Vector3()) {
    return out.copy(this.forward).applyAxisAngle(this.up, this.yaw);
  }

  eye(alpha: number, out = new Vector3()) {
    out.lerpVectors(this.body.previous.position, this.body.position, alpha);
    return out.addScaledVector(this.up, this.o.eye - this.ride);
  }

  view(pitch: number, out = new Quaternion()) {
    frameQuaternion(this.up, this.forward, out);
    out.multiply(turnQ.setFromAxisAngle(Y, this.yaw));
    return out.multiply(turnQ.setFromAxisAngle(tmp.set(1, 0, 0), pitch));
  }

  launch(velocity: Vector3, time: number) {
    this.body.velocity.copy(velocity);
    this.body.wake();
    this.flying = time * 0.85;
    this.cut = true;
    this.grounded = false;
    this.coyote = 0;
  }

  get launched() {
    return this.flying > 0;
  }

  teleport(feet: Vector3, up?: Vector3) {
    if (up) {
      this.up.copy(up).normalize();
      this.forward.projectOnPlane(this.up).normalize();
    }
    this.body.teleport(feet.clone().addScaledVector(this.up, this.ride), frameQuaternion(this.up, this.forward));
    this.flying = 0;
  }

  dispose() {
    this.off();
    this.world.remove(this.body);
  }

  private probe() {
    const down = tmp2.copy(this.up).negate();
    const max = this.ride + CHARACTER.snap;
    const filter = (b: Body) => b !== this.body && !b.held && !this.ignore.has(b);
    let hit = this.world.raycast(this.body.position, down, max, filter);
    if (hit) return hit;
    const side = new Vector3().crossVectors(this.up, this.forward);
    const fwd = this.forward;
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const from = this.body.position
        .clone()
        .addScaledVector(side, a * this.o.radius * 0.7)
        .addScaledVector(fwd, b * this.o.radius * 0.7);
      const h = this.world.raycast(from, down, max, filter);
      if (h && (!hit || h.distance < hit.distance)) hit = h;
    }
    return hit;
  }

  private orient(h: number) {
    this.world.gravityAt(this.body.position, g);
    const strength = g.length();
    if (strength > 0.05) {
      const target = tmp.copy(g).divideScalar(-strength);
      const angle = this.up.angleTo(target);
      if (angle > 1e-5) {
        const k = Math.min(1, (1 - Math.exp(-this.o.turn * h)) + (0.6 * h) / angle);
        const next = this.up.clone().lerp(target, Math.min(1, k)).normalize();
        turnQ.setFromUnitVectors(this.up, next);
        this.forward.applyQuaternion(turnQ);
        this.up.copy(next);
      }
    }
    this.forward.projectOnPlane(this.up).normalize();
    frameQuaternion(this.up, this.forward, this.body.quaternion);
    this.body.updateInertia();
    return strength;
  }

  private step(h: number) {
    const b = this.body;
    const v = b.velocity;
    this.orient(h);
    this.jumpTimer -= h;
    this.flying -= h;
    if (this.input.jump && !this.wasJump) this.buffer = CHARACTER.buffer;
    this.wasJump = this.input.jump;
    this.buffer -= h;
    const hit = this.jumpTimer > 0 || this.flying > 0 ? null : this.probe();
    const walkable = !!hit && hit.normal.dot(this.up) >= Math.cos(this.o.slope);
    const wasGrounded = this.grounded;
    this.grounded = walkable;
    this.ground = walkable ? hit : null;
    if (this.grounded) {
      this.coyote = CHARACTER.coyote;
      this.cut = false;
      if (!wasGrounded) {
        this.landed++;
        this.airTime = 0;
      }
    } else {
      this.coyote -= h;
      this.airTime += h;
    }
    const groundVel = new Vector3();
    if (this.ground?.body) this.ground.body.pointVelocity(this.ground.point, groundVel);
    this.world.gravityAt(b.position, g);
    if (this.ground) {
      const x = this.ground.distance - this.ride;
      const vrel = tmp.subVectors(v, groundVel).dot(this.up);
      const w = CHARACTER.stiffness;
      const accel = Math.max(-80, Math.min(80, -w * w * x - 2 * CHARACTER.damping * w * vrel)) - g.dot(this.up);
      v.addScaledVector(this.up, accel * h);
      const other = this.ground.body;
      if (other?.dynamic) other.applyImpulse(tmp.copy(this.up).multiplyScalar(-accel * h * this.o.mass * 0.5), this.ground.point);
    }
    const wish = new Vector3();
    if (this.flying <= 0) {
      const fwd = this.heading(tmp2);
      const right = new Vector3().crossVectors(fwd, this.up);
      wish.addScaledVector(fwd, this.input.z).addScaledVector(right, this.input.x);
      if (wish.lengthSq() > 1) wish.normalize();
      wish.multiplyScalar(this.input.run ? this.o.run : this.o.speed);
      for (const m of this.world.contacts(b)) {
        const n = m.b === b ? m.normal.clone() : m.normal.clone().negate();
        const rise = n.dot(this.up);
        if (rise > Math.cos(this.o.slope) || rise < -0.2) continue;
        n.addScaledVector(this.up, -rise);
        if (n.lengthSq() < 1e-6) continue;
        n.normalize();
        const into = wish.dot(n);
        if (into < 0 && rise > 0.05) wish.addScaledVector(n, -into);
      }
      if (this.ground) {
        const n = this.ground.normal;
        const speed = wish.length();
        wish.projectOnPlane(n);
        if (wish.lengthSq() > 1e-9) wish.setLength(speed);
      }
      const current = tmp.subVectors(v, groundVel);
      if (!this.ground) current.addScaledVector(this.up, -current.dot(this.up));
      else current.projectOnPlane(this.ground.normal);
      const delta = wish.sub(current);
      if (!this.ground) delta.projectOnPlane(this.up);
      const limit = (this.ground ? this.o.accel : this.o.air) * h;
      if (delta.length() > limit) delta.setLength(limit);
      v.add(delta);
    }
    if (this.buffer > 0 && this.coyote > 0) {
      const along = tmp.subVectors(v, groundVel).dot(this.up);
      v.addScaledVector(this.up, this.o.jump - along);
      const other = this.ground?.body;
      if (other?.dynamic) other.applyImpulse(tmp.copy(this.up).multiplyScalar(-this.o.jump * this.o.mass * 0.3), this.ground!.point);
      this.buffer = 0;
      this.coyote = 0;
      this.jumpTimer = 0.2;
      this.grounded = false;
      this.ground = null;
      this.jumps++;
    }
    const rising = v.dot(this.up);
    if (!this.grounded && !this.input.jump && rising > 0 && !this.cut && this.flying <= 0 && this.jumpTimer < 0.15) {
      v.addScaledVector(this.up, -rising * 0.45);
      this.cut = true;
    }
  }
}

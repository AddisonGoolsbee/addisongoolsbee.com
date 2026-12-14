import { CircleGeometry, Mesh, MeshBasicMaterial, Quaternion, Vector3, type Object3D, type PerspectiveCamera } from "three";
import { Body } from "./body";
import { capsule } from "./shapes";
import type { RayHit, World } from "./world";
import { viewFov, widenFov } from "../view";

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
  sprint?: number;
  jump?: number;
  slope?: number;
  accel?: number;
  stop?: number;
  air?: number;
  turn?: number;
  crouch?: number;
  standoff?: number;
  head?: number;
  shadow?: Object3D;
  plant?: boolean;
}

export interface MoveInput {
  x: number;
  z: number;
  run: boolean;
  jump: boolean;
  crouch?: boolean;
}

export const CHARACTER = {
  radius: 0.3,
  height: 1.75,
  step: 0.38,
  eye: 1.62,
  mass: 60,
  speed: 4.2,
  sprint: 1.6,
  jump: 5.2,
  slope: (50 * Math.PI) / 180,
  accel: 0.08,
  stop: 0.06,
  air: 0.3,
  turn: 0.125,
  snap: 0.3,
  stiffness: 18,
  damping: 0.8,
  coyote: 0.1,
  buffer: 0.12,
  bob: 0.03,
  fov: 6,
  crouch: 1.1,
  crouchSpeed: 0.5,
  flyAccel: 0.25,
  eyeRate: 12,
  head: 0.12,
  standoff: 0.4,
  shove: 2.4,
  shoveMass: 8,
  lift: 0.04,
  shadow: 0.32,
  shadowReach: 30,
};

export interface CameraOptions {
  fov?: number;
  reduced?: boolean;
  zoom?: number;
}

const Y = new Vector3(0, 1, 0);
const NEG_Z = new Vector3(0, 0, -1);
const Z = new Vector3(0, 0, 1);
const tmp = new Vector3();
const tmp2 = new Vector3();
const g = new Vector3();
const turnQ = new Quaternion();
const aim = new Vector3();
const axis = new Vector3();
const fall = new Vector3();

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
  readonly legs: Body;
  readonly up: Vector3;
  readonly forward: Vector3;
  readonly o: Required<Omit<ControllerOptions, "position" | "up" | "forward" | "shadow">>;
  private shadow: Mesh<CircleGeometry, MeshBasicMaterial> | null = null;
  ride: number;
  input: MoveInput = { x: 0, z: 0, run: false, jump: false };
  yaw = 0;
  pitch = 0;
  crouched = false;
  mode: "walk" | "fly" = "walk";
  private eyeHeight: number;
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
  private bobPhase = 0;
  private headView = new Quaternion();
  private ignore = new Set<Body>();
  private legsFrom = new Vector3();
  private legsVelocity = new Vector3();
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
      sprint: o.sprint ?? CHARACTER.sprint,
      jump: o.jump ?? CHARACTER.jump,
      slope: o.slope ?? CHARACTER.slope,
      accel: o.accel ?? CHARACTER.accel,
      stop: o.stop ?? CHARACTER.stop,
      air: o.air ?? CHARACTER.air,
      turn: o.turn ?? CHARACTER.turn,
      crouch: o.crouch ?? CHARACTER.crouch,
      standoff: o.standoff ?? CHARACTER.standoff,
      head: o.head ?? CHARACTER.head,
      plant: o.plant ?? false,
    };
    const length = this.o.height - this.o.step;
    this.ride = this.o.step + length / 2;
    this.eyeHeight = this.o.eye;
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
    this.legs = world.add({
      shape: capsule(this.o.radius, this.legLength),
      position: this.legsAt(new Vector3()),
      quaternion: this.body.quaternion,
      mass: this.o.mass,
      fixedRotation: true,
      friction: 0,
      restitution: 0,
      linearDamping: 0,
      angularDamping: 0,
      gravityScale: 0,
      grabbable: false,
      touch: "loose",
      query: false,
      name: "legs",
    });
    world.keepAwake(this.legs);
    world.ignorePair(this.body, this.legs);
    this.legsFrom.copy(this.legs.position);
    if (o.shadow) {
      this.shadow = new Mesh(new CircleGeometry(this.o.radius, 24), new MeshBasicMaterial({ color: "#05070f", transparent: true, opacity: CHARACTER.shadow, depthWrite: false }));
      this.shadow.renderOrder = 1;
      o.shadow.add(this.shadow);
    }
    const offStep = world.onStep((h) => {
      this.kicked();
      this.step(h);
      this.placeLegs();
    });
    const offEnd = world.onStepEnd(() => this.shove());
    this.off = () => {
      offStep();
      offEnd();
    };
  }

  private get legLength() {
    return this.o.step + this.o.radius - CHARACTER.lift;
  }

  private legsAt(out: Vector3) {
    return out.copy(this.body.position).addScaledVector(this.up, CHARACTER.lift + this.legLength / 2 - this.ride);
  }

  private shove() {
    const along = tmp2.copy(this.body.velocity).addScaledVector(this.up, -this.body.velocity.dot(this.up));
    const speed = along.length();
    if (speed < 1e-3) return;
    along.divideScalar(speed);
    for (const m of [...this.world.contacts(this.legs), ...this.world.contacts(this.body)]) {
      const other = m.a === this.legs || m.a === this.body ? m.b : m.a;
      if (!other.dynamic || other.held) continue;
      const cap = (CHARACTER.shove * CHARACTER.shoveMass) / (CHARACTER.shoveMass + other.mass);
      const pushed = other.velocity.dot(along);
      if (pushed > cap) other.velocity.addScaledVector(along, cap - pushed);
    }
  }

  private kicked() {
    const l = this.legs;
    const drift = tmp.copy(l.position).sub(this.legsFrom).addScaledVector(this.legsVelocity, -this.world.fixed);
    drift.addScaledVector(this.up, -drift.dot(this.up));
    this.body.position.add(drift);
    const dv = tmp.subVectors(l.velocity, this.legsVelocity);
    this.body.velocity.addScaledVector(dv, 1).addScaledVector(this.up, -dv.dot(this.up));
  }

  private placeLegs() {
    const l = this.legs;
    this.legsAt(l.position);
    l.previous.position.copy(l.position);
    l.quaternion.copy(this.body.quaternion);
    l.velocity.copy(this.body.velocity);
    this.legsFrom.copy(l.position);
    this.legsVelocity.copy(l.velocity);
  }

  get feet() {
    return this.body.position.clone().addScaledVector(this.up, -this.ride);
  }

  private mine(b: Body) {
    return b !== this.body && b !== this.legs && !b.held && !this.ignore.has(b);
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
    return out.addScaledVector(this.up, this.eyeHeight - this.ride);
  }

  view(pitch: number, out = new Quaternion()) {
    frameQuaternion(this.up, this.forward, out);
    out.multiply(turnQ.setFromAxisAngle(Y, this.yaw));
    return out.multiply(turnQ.setFromAxisAngle(tmp.set(1, 0, 0), pitch));
  }

  get height() {
    return this.crouched ? this.o.crouch : this.o.height;
  }

  fly(on: boolean) {
    this.mode = on ? "fly" : "walk";
    this.body.gravityScale = on ? 0 : 1;
    this.grounded = false;
    this.ground = null;
    this.body.wake();
  }

  private setCrouch(on: boolean) {
    if (on === this.crouched) return;
    if (!on) {
      const room = this.o.height - this.o.crouch + 0.05;
      const top = this.body.position.clone().addScaledVector(this.up, this.ride - this.o.step / 2);
      const filter = (b: Body) => this.mine(b);
      if (this.world.raycast(top, this.up, room, filter)) return;
    }
    const before = this.ride;
    this.crouched = on;
    const length = this.height - this.o.step;
    this.ride = this.o.step + length / 2;
    this.body.reshape(capsule(this.o.radius, length));
    const shift = this.ride - before;
    this.body.position.addScaledVector(this.up, shift);
    this.body.previous.position.addScaledVector(this.up, shift);
  }

  get strides() {
    return Math.floor((this.bobPhase * 2 + Math.PI / 2) / (Math.PI * 2));
  }

  get sprinting() {
    return this.grounded && this.input.run && this.body.velocity.clone().projectOnPlane(this.up).length() > this.o.speed * 1.1;
  }

  place(camera: PerspectiveCamera, pitch: number, alpha: number, dt: number, o: CameraOptions) {
    this.eye(alpha, camera.position);
    const speed = this.body.velocity.clone().projectOnPlane(this.up).length();
    if (this.grounded && speed > 0.3) this.bobPhase += dt * speed * 2.4;
    else this.bobPhase = 0;
    if (!o.reduced) camera.position.addScaledVector(this.up, Math.sin(this.bobPhase * 2) * CHARACTER.bob * Math.min(1, speed / this.o.speed));
    camera.quaternion.copy(this.view(pitch, this.headView));
    const ahead = tmp.copy(NEG_Z).applyQuaternion(camera.quaternion);
    const back = this.world.clearance(camera.position, this.o.standoff, (b) => this.mine(b), tmp2).sub(camera.position).dot(ahead);
    if (back < 0) camera.position.addScaledVector(ahead, back);
    this.world.clearance(camera.position, this.o.head, (b) => this.mine(b), camera.position);
    this.cast(alpha);
    const fov = ((o.fov === undefined ? viewFov(camera.aspect) : widenFov(o.fov, camera.aspect)) + (!o.reduced && this.sprinting ? CHARACTER.fov : 0)) / (o.zoom ?? 1);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 10);
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  launch(velocity: Vector3, time: number) {
    this.body.velocity.copy(velocity);
    this.body.wake();
    this.flying = time * 0.85;
    this.grounded = false;
    this.coyote = 0;
  }

  get launched() {
    return this.flying > 0;
  }

  teleport(feet: Vector3, up?: Vector3) {
    if (up) {
      aim.copy(up).normalize();
      if (this.forward.clone().projectOnPlane(aim).lengthSq() < 1e-6) this.forward.applyQuaternion(turnQ.setFromUnitVectors(this.up, aim));
      this.up.copy(aim);
      this.forward.projectOnPlane(this.up).normalize();
    }
    this.body.teleport(feet.clone().addScaledVector(this.up, this.ride), frameQuaternion(this.up, this.forward));
    this.legs.teleport(this.legsAt(tmp2), this.body.quaternion);
    this.placeLegs();
    this.flying = 0;
  }

  hideShadow() {
    if (this.shadow) this.shadow.visible = false;
  }

  dispose() {
    this.off();
    this.world.remove(this.body);
    this.world.remove(this.legs);
    if (!this.shadow) return;
    this.shadow.removeFromParent();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
  }

  private cast(alpha: number) {
    const s = this.shadow;
    if (!s) return;
    const from = this.eye(alpha, tmp2);
    const hit = this.world.raycast(from, tmp.copy(this.up).negate(), CHARACTER.shadowReach, (b) => this.mine(b));
    s.visible = !!hit;
    if (!hit) return;
    const height = Math.max(0, from.distanceTo(hit.point) - this.eyeHeight);
    s.position.copy(hit.point).addScaledVector(hit.normal, 0.02);
    s.quaternion.setFromUnitVectors(Z, hit.normal);
    s.scale.setScalar(1 + height * 0.1);
    s.material.opacity = CHARACTER.shadow / (1 + height * 0.4);
  }

  private probe() {
    const down = tmp2.copy(this.up).negate();
    const max = this.ride + CHARACTER.snap;
    const filter = (b: Body) => this.mine(b);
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
      const target = aim.copy(g).divideScalar(-strength);
      const angle = this.up.angleTo(target);
      if (angle > 1e-5) {
        axis.crossVectors(this.up, target);
        if (axis.lengthSq() < 1e-10) axis.copy(this.forward);
        turnQ.setFromAxisAngle(axis.normalize(), angle * (1 - (1 - this.o.turn) ** (h * 60)));
        this.up.applyQuaternion(turnQ).normalize();
        this.forward.applyQuaternion(turnQ);
      }
    }
    this.forward.projectOnPlane(this.up).normalize();
    frameQuaternion(this.up, this.forward, this.body.quaternion);
    this.body.updateInertia();
    return strength;
  }

  private flyStep(h: number) {
    this.forward.projectOnPlane(this.up).normalize();
    frameQuaternion(this.up, this.forward, this.body.quaternion);
    const look = this.heading(tmp2);
    const right = new Vector3().crossVectors(look, this.up);
    look.multiplyScalar(Math.cos(this.pitch)).addScaledVector(this.up, Math.sin(this.pitch));
    const rise = (this.input.jump ? 1 : 0) - (this.input.crouch ? 1 : 0);
    const wish = new Vector3().addScaledVector(look, this.input.z).addScaledVector(right, this.input.x).addScaledVector(this.up, rise);
    if (wish.lengthSq() > 1) wish.normalize();
    const top = this.o.speed * (this.input.run ? this.o.sprint : 1);
    const delta = wish.multiplyScalar(top).sub(this.body.velocity);
    const limit = (top / CHARACTER.flyAccel) * h;
    if (delta.length() > limit) delta.setLength(limit);
    this.body.velocity.add(delta);
  }

  private step(h: number) {
    const b = this.body;
    const v = b.velocity;
    this.setCrouch(!!this.input.crouch && this.mode === "walk");
    const eyeTarget = this.crouched ? this.o.eye - (this.o.height - this.o.crouch) : this.o.eye;
    this.eyeHeight += (eyeTarget - this.eyeHeight) * Math.min(1, CHARACTER.eyeRate * h);
    if (this.mode === "fly") return this.flyStep(h);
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
      if (!wasGrounded) {
        this.landed++;
        this.airTime = 0;
      }
    } else {
      this.coyote -= h;
      this.airTime += h;
    }
    const groundVel = new Vector3();
    if (this.ground?.body) this.ground.body.pointVelocity(this.ground.body.dynamic ? this.ground.point : b.position, groundVel);
    this.world.gravityAt(b.position, g);
    if (this.ground) {
      const x = this.ground.distance - this.ride;
      const vrel = tmp.subVectors(v, groundVel).dot(this.up);
      const w = CHARACTER.stiffness;
      const spring = Math.max(-80, Math.min(80, -w * w * x - 2 * CHARACTER.damping * w * vrel));
      v.addScaledVector(this.up, (this.o.plant ? spring : spring - g.dot(this.up)) * h);
      const other = this.ground.body;
      if (other?.dynamic) other.applyImpulse(tmp.copy(this.up).multiplyScalar(-(spring - g.dot(this.up)) * h * this.o.mass * 0.5), this.ground.point);
    }
    const wish = new Vector3();
    const strength = g.length();
    if (this.flying <= 0 && (this.ground || strength > 0.05)) {
      const fwd = this.heading(tmp2);
      const right = new Vector3().crossVectors(fwd, this.up);
      wish.addScaledVector(fwd, this.input.z).addScaledVector(right, this.input.x);
      if (wish.lengthSq() > 1) wish.normalize();
      const pushing = wish.lengthSq() > 1e-6;
      wish.multiplyScalar(this.crouched ? this.o.speed * CHARACTER.crouchSpeed : this.input.run ? this.o.speed * this.o.sprint : this.o.speed);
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
      if (!this.ground) current.projectOnPlane(fall.copy(g).divideScalar(strength));
      else if (this.o.plant && !pushing) current.addScaledVector(this.up, -current.dot(this.up));
      else current.projectOnPlane(this.ground.normal);
      const delta = wish.sub(current);
      if (!this.ground) delta.projectOnPlane(fall);
      const top = this.o.speed * (this.crouched ? CHARACTER.crouchSpeed : this.input.run ? this.o.sprint : 1);
      const rate = top / (pushing ? this.o.accel : this.o.stop);
      const limit = rate * (this.ground ? 1 : this.o.air) * h;
      if (delta.length() > limit) delta.setLength(limit);
      v.add(delta);
    }
    if (this.ground && this.o.plant) v.addScaledVector(g, -h * b.gravityScale);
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
  }
}

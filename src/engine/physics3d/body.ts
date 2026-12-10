import { Quaternion, Vector3 } from "three";
import { shapeInertia, shapeRadius, shapeVolume, type Shape } from "./shapes";
import { invert3, rotateTensor } from "./mat3";

export type BodyKind = "dynamic" | "static" | "kinematic";

export interface BodyOptions {
  shape: Shape;
  kind?: BodyKind;
  position?: Vector3;
  quaternion?: Quaternion;
  velocity?: Vector3;
  angular?: Vector3;
  mass?: number;
  density?: number;
  friction?: number;
  restitution?: number;
  linearDamping?: number;
  angularDamping?: number;
  gravityScale?: number;
  fixedRotation?: boolean;
  group?: number;
  mask?: number;
  sleeping?: boolean;
  grabbable?: boolean;
  item?: string;
  name?: string;
  touch?: "all" | "loose";
  query?: boolean;
}

let nextId = 1;

export class Body {
  readonly id = nextId++;
  shape: Shape;
  readonly kind: BodyKind;
  readonly position: Vector3;
  readonly quaternion: Quaternion;
  readonly velocity: Vector3;
  readonly angular: Vector3;
  readonly force = new Vector3();
  readonly torque = new Vector3();
  readonly previous = { position: new Vector3(), quaternion: new Quaternion() };
  readonly pseudo = { velocity: new Vector3(), angular: new Vector3() };
  mass: number;
  invMass: number;
  invInertiaLocal: number[];
  readonly invInertia = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  friction: number;
  restitution: number;
  linearDamping: number;
  angularDamping: number;
  gravityScale: number;
  group: number;
  mask: number;
  sleeping: boolean;
  sleepTimer = 0;
  grabbable: boolean;
  item?: string;
  name?: string;
  held = false;
  readonly touch: "all" | "loose";
  readonly query: boolean;
  radius: number;
  readonly min = new Vector3();
  readonly max = new Vector3();
  stamp = -1;
  worldVerts: Vector3[] = [];
  worldNormals: Vector3[] = [];
  worldOffsets: number[] = [];

  constructor(o: BodyOptions) {
    this.shape = o.shape;
    this.kind = o.kind ?? "dynamic";
    this.position = o.position?.clone() ?? new Vector3();
    this.quaternion = o.quaternion?.clone() ?? new Quaternion();
    this.velocity = o.velocity?.clone() ?? new Vector3();
    this.angular = o.angular?.clone() ?? new Vector3();
    const dynamic = this.kind === "dynamic";
    this.mass = dynamic ? o.mass ?? shapeVolume(o.shape) * (o.density ?? 500) : 0;
    this.invMass = dynamic ? 1 / this.mass : 0;
    this.invInertiaLocal = dynamic && !o.fixedRotation ? invert3(shapeInertia(o.shape, this.mass)) : [0, 0, 0, 0, 0, 0, 0, 0, 0];
    this.friction = o.friction ?? 0.6;
    this.restitution = o.restitution ?? 0.2;
    this.linearDamping = o.linearDamping ?? 0.05;
    this.angularDamping = o.angularDamping ?? 0.12;
    this.gravityScale = o.gravityScale ?? 1;
    this.group = o.group ?? 1;
    this.mask = o.mask ?? 0xffff;
    this.sleeping = dynamic && !!o.sleeping;
    this.grabbable = o.grabbable ?? dynamic;
    this.item = o.item;
    this.name = o.name;
    this.touch = o.touch ?? "all";
    this.query = o.query ?? true;
    this.radius = shapeRadius(o.shape);
    this.previous.position.copy(this.position);
    this.previous.quaternion.copy(this.quaternion);
    this.updateInertia();
  }

  get dynamic() {
    return this.kind === "dynamic";
  }

  get moving() {
    return this.kind === "kinematic" || (this.kind === "dynamic" && !this.sleeping);
  }

  get effectiveInvMass() {
    return this.dynamic && !this.sleeping ? this.invMass : 0;
  }

  updateInertia() {
    rotateTensor(this.invInertiaLocal, this.quaternion, this.invInertia);
  }

  wake() {
    if (!this.dynamic) return;
    this.sleeping = false;
    this.sleepTimer = 0;
  }

  sleep() {
    this.sleeping = true;
    this.velocity.set(0, 0, 0);
    this.angular.set(0, 0, 0);
  }

  pointVelocity(point: Vector3, out = new Vector3()) {
    out.subVectors(point, this.position).crossVectors(this.angular, out).add(this.velocity);
    return out;
  }

  applyImpulse(impulse: Vector3, point?: Vector3) {
    if (!this.dynamic) return;
    this.wake();
    this.velocity.addScaledVector(impulse, this.invMass);
    if (!point) return;
    const r = new Vector3().subVectors(point, this.position).cross(impulse);
    applyTensor(this.invInertia, r);
    this.angular.add(r);
  }

  applyForce(force: Vector3, point?: Vector3) {
    if (!this.dynamic) return;
    this.force.add(force);
    if (point) this.torque.add(new Vector3().subVectors(point, this.position).cross(force));
  }

  reshape(shape: Shape) {
    this.shape = shape;
    this.radius = shapeRadius(shape);
    this.stamp = -1;
    this.wake();
  }

  teleport(position: Vector3, quaternion?: Quaternion) {
    this.position.copy(position);
    if (quaternion) this.quaternion.copy(quaternion);
    this.previous.position.copy(this.position);
    this.previous.quaternion.copy(this.quaternion);
    this.velocity.set(0, 0, 0);
    this.angular.set(0, 0, 0);
    this.stamp = -1;
    this.updateInertia();
    this.wake();
  }

  drive(position: Vector3, quaternion: Quaternion, h: number) {
    this.velocity.subVectors(position, this.position).divideScalar(h);
    turn.copy(quaternion).multiply(inverse.copy(this.quaternion).invert());
    if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
    const s = Math.sqrt(Math.max(0, 1 - turn.w * turn.w));
    const angle = 2 * Math.atan2(s, turn.w);
    if (s < 1e-9) this.angular.set(0, 0, 0);
    else this.angular.set(turn.x / s, turn.y / s, turn.z / s).multiplyScalar(angle / h);
  }

  interpolate(alpha: number, position: Vector3, quaternion: Quaternion) {
    position.lerpVectors(this.previous.position, this.position, alpha);
    quaternion.slerpQuaternions(this.previous.quaternion, this.quaternion, alpha);
  }
}

const turn = new Quaternion();
const inverse = new Quaternion();

export function applyTensor(m: number[], v: Vector3) {
  const { x, y, z } = v;
  v.set(m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z);
  return v;
}

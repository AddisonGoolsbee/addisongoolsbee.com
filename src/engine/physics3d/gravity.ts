import { Box3, Matrix3, Quaternion, Vector3 } from "three";

export interface ZoneOptions {
  g: number;
  range?: number;
  priority?: number;
  name?: string;
  on?: boolean;
  region?: Box3 | null;
}

export interface Rounded extends ZoneOptions {
  round?: number;
}

export type Tags = Omit<ZoneOptions, "g" | "range" | "region">;

interface Base {
  g: number;
  range: number;
  priority: number;
  name: string;
  on: boolean;
  region: Box3 | null;
}

export type SphereZone = Base & { kind: "sphere"; center: Vector3; radius: number };
export type ShellZone = Base & { kind: "shell"; center: Vector3; radius: number };
export type CylinderZone = Base & { kind: "cylinder"; from: Vector3; to: Vector3; radius: number; round: number };
export type BoxZone = Base & { kind: "box"; center: Vector3; half: Vector3; quaternion: Quaternion; round: number };
export type PlaneZone = Base & { kind: "plane"; down: Vector3 };
export type SpinZone = Base & { kind: "spin"; origin: Vector3; axis: Vector3; omega: number };

export type Zone = SphereZone | ShellZone | CylinderZone | BoxZone | PlaneZone | SpinZone;

export const SHELL_SKIN = 0.25;

const base = (o: Partial<ZoneOptions>): Base => ({ g: o.g ?? 0, range: o.range ?? Infinity, priority: o.priority ?? 0, name: o.name ?? "", on: o.on ?? true, region: o.region ?? null });

export const zone = {
  sphere: (center: Vector3, radius: number, o: ZoneOptions): SphereZone => ({ ...base(o), kind: "sphere", center, radius }),
  shell: (center: Vector3, radius: number, o: ZoneOptions): ShellZone => ({ ...base(o), kind: "shell", center, radius }),
  cylinder(from: Vector3, to: Vector3, radius: number, o: Rounded): CylinderZone {
    const round = Math.min(o.round ?? 1, radius, from.distanceTo(to) / 2);
    return { ...base(o), kind: "cylinder", from, to, radius, round };
  },
  box(center: Vector3, half: Vector3, o: Rounded & { quaternion?: Quaternion }): BoxZone {
    const round = Math.min(o.round ?? 1, half.x, half.y, half.z);
    return { ...base(o), kind: "box", center, half, quaternion: o.quaternion ?? new Quaternion(), round };
  },
  plane(g: Vector3, region: Box3 | null = null, o: Tags = {}): PlaneZone {
    const n = g.length();
    return { ...base({ ...o, region }), g: n, kind: "plane", down: n > 0 ? g.clone().divideScalar(n) : new Vector3(0, -1, 0) };
  },
  spin: (origin: Vector3, axis: Vector3, omega: number, region: Box3 | null = null, o: Tags = {}): SpinZone => ({ ...base({ ...o, region }), kind: "spin", origin, axis: axis.clone().normalize(), omega }),
};

export function aimPlane(z: PlaneZone, g: Vector3) {
  z.g = g.length();
  if (z.g > 0) z.down.copy(g).divideScalar(z.g);
}

const d = new Vector3();
const q = new Vector3();
const inv = new Quaternion();
const AXES = ["x", "y", "z"] as const;

function toward(p: Vector3, target: Vector3, g: number, out: Vector3) {
  out.subVectors(target, p);
  const n = out.length();
  return n > 1e-9 ? out.multiplyScalar(g / n) : out.set(0, 0, 0);
}

function floorOf(region: Box3, down: Vector3, p: Vector3) {
  const x = down.x > 0 ? region.max.x : region.min.x;
  const y = down.y > 0 ? region.max.y : region.min.y;
  const z = down.z > 0 ? region.max.z : region.min.z;
  return x * down.x + y * down.y + z * down.z - p.dot(down);
}

export function probe(z: Zone, p: Vector3, out: Vector3): number {
  if (z.region && !z.region.containsPoint(p)) return -1;
  switch (z.kind) {
    case "sphere": {
      const r = p.distanceTo(z.center);
      if (r > z.radius + z.range) return -1;
      toward(p, z.center, z.g, out);
      return Math.abs(r - z.radius);
    }
    case "shell": {
      const r = p.distanceTo(z.center);
      if (r > z.radius + SHELL_SKIN || r < z.radius - z.range) return -1;
      toward(p, z.center, -z.g, out);
      return Math.abs(z.radius - r);
    }
    case "cylinder": {
      const axis = q.subVectors(z.to, z.from);
      const length = axis.length() - 2 * z.round;
      axis.normalize();
      d.subVectors(p, z.from).addScaledVector(axis, -z.round);
      const along = d.dot(axis);
      d.addScaledVector(axis, -along);
      const radial = d.length();
      const core = z.radius - z.round;
      if (radial > core) d.multiplyScalar(core / radial);
      d.add(z.from).addScaledVector(axis, z.round + Math.min(length, Math.max(0, along)));
      const r = p.distanceTo(d);
      if (r > z.round + z.range) return -1;
      toward(p, d, z.g, out);
      return Math.abs(r - z.round);
    }
    case "box": {
      inv.copy(z.quaternion).invert();
      d.subVectors(p, z.center).applyQuaternion(inv);
      q.copy(d);
      let inside = true;
      for (const k of AXES) {
        const h = z.half[k] - z.round;
        if (q[k] > h) (q[k] = h), (inside = false);
        else if (q[k] < -h) (q[k] = -h), (inside = false);
      }
      if (inside) {
        let best: (typeof AXES)[number] = "x";
        for (const k of AXES) if (z.half[k] - Math.abs(d[k]) < z.half[best] - Math.abs(d[best])) best = k;
        out.set(0, 0, 0)[best] = -Math.sign(d[best]) * z.g;
        out.applyQuaternion(z.quaternion);
        return z.half[best] - Math.abs(d[best]);
      }
      const r = d.distanceTo(q);
      if (r > z.round + z.range) return -1;
      toward(d, q, z.g, out).applyQuaternion(z.quaternion);
      return Math.abs(r - z.round);
    }
    case "plane": {
      out.copy(z.down).multiplyScalar(z.g);
      return z.region ? floorOf(z.region, z.down, p) : Infinity;
    }
    case "spin": {
      out.subVectors(p, z.origin);
      out.addScaledVector(z.axis, -out.dot(z.axis)).multiplyScalar(z.omega * z.omega);
      return Infinity;
    }
  }
}

const scratch = new Vector3();
const mid = new Vector3();

function reach(z: Zone, p: Vector3) {
  switch (z.kind) {
    case "sphere":
      return p.distanceTo(z.center) - z.radius - z.range;
    case "shell":
      return p.distanceTo(z.center) - z.radius - SHELL_SKIN;
    case "cylinder":
      return p.distanceTo(mid.lerpVectors(z.from, z.to, 0.5)) - z.from.distanceTo(z.to) / 2 - z.radius - z.range;
    case "box":
      return p.distanceTo(z.center) - z.half.length() - z.range;
    default:
      return -Infinity;
  }
}

export function zonesNear(zones: readonly Zone[], p: Vector3, radius: number, out: Zone[] = []) {
  out.length = 0;
  for (const z of zones) if (reach(z, p) <= radius && (!z.region || z.region.distanceToPoint(p) <= radius)) out.push(z);
  return out;
}

export function resolve(zones: readonly Zone[], p: Vector3, out: Vector3): Zone | null {
  let best: Zone | null = null;
  let near = Infinity;
  out.set(0, 0, 0);
  for (const z of zones) {
    if (!z.on || (best && z.priority < best.priority)) continue;
    const s = probe(z, p, scratch);
    if (s < 0 || (best && z.priority === best.priority && s >= near)) continue;
    best = z;
    near = s;
    out.copy(scratch);
  }
  return best;
}

export const gravityAt = (zones: readonly Zone[], p: Vector3, out = new Vector3()) => (resolve(zones, p, out), out);

const unused = new Vector3();

export const zoneAt = (zones: readonly Zone[], p: Vector3) => resolve(zones, p, unused);

export function flight(zones: readonly Zone[], from: Vector3, velocity: Vector3, time: number, h: number) {
  const p = from.clone();
  const v = velocity.clone();
  const g = new Vector3();
  for (let i = 0, n = Math.round(time / h); i < n; i++) {
    v.addScaledVector(gravityAt(zones, p, g), h);
    p.addScaledVector(v, h);
  }
  return p;
}

const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);
const NUDGE = 0.01;

const j = new Matrix3();
const jt = new Matrix3();
const a = new Matrix3();
const m = new Matrix3();
const trial = new Vector3();
const grad = new Vector3();
const step = new Vector3();

function refine(zones: readonly Zone[], from: Vector3, to: Vector3, time: number, h: number, v: Vector3) {
  let at = flight(zones, from, v, time, h);
  let miss = at.distanceTo(to);
  let damp = 1e-3;
  for (let i = 0; i < 30 && miss > 1e-4; i++) {
    const cols = [AXIS_X, AXIS_Y, AXIS_Z].map((x) => flight(zones, from, v.clone().addScaledVector(x, NUDGE), time, h).sub(at).divideScalar(NUDGE));
    j.set(cols[0].x, cols[1].x, cols[2].x, cols[0].y, cols[1].y, cols[2].y, cols[0].z, cols[1].z, cols[2].z);
    jt.copy(j).transpose();
    a.multiplyMatrices(jt, j);
    grad.subVectors(to, at).applyMatrix3(jt);
    let moved = false;
    for (let k = 0; k < 10 && !moved; k++) {
      m.copy(a);
      for (const d of [0, 4, 8]) m.elements[d] *= 1 + damp;
      if (Math.abs(m.determinant()) < 1e-12) break;
      step.copy(grad).applyMatrix3(m.invert());
      const next = flight(zones, from, trial.copy(v).add(step), time, h);
      if (next.distanceTo(to) < miss) {
        v.copy(trial);
        at = next;
        miss = next.distanceTo(to);
        damp = Math.max(damp / 4, 1e-7);
        moved = true;
      } else damp *= 4;
    }
    if (!moved) break;
  }
  return miss;
}

const START = [1, 0.5, 0.25, 0];

export function steerLaunch(zones: readonly Zone[], from: Vector3, to: Vector3, time: number, h: number, current: Vector3) {
  const v = current.clone();
  refine(zones, from, to, time, h, v);
  return v;
}

export function solveLaunch(zones: readonly Zone[], from: Vector3, to: Vector3, time: number, h = 1 / 120) {
  const pull = gravityAt(zones, from);
  const best = new Vector3();
  let least = Infinity;
  for (const k of START) {
    const v = new Vector3().subVectors(to, from).divideScalar(time).addScaledVector(pull, (-time / 2) * k);
    const miss = refine(zones, from, to, time, h, v);
    if (miss < least) {
      least = miss;
      best.copy(v);
    }
    if (least < 0.01) break;
  }
  return best;
}

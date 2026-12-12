import { Vector3 } from "three";
import { JUG } from "../../engine/props/jug";

export const FLOOR = { x0: -13, x1: 13, z0: -24, z1: 16, thick: 1.2 };
export const END_Z = FLOOR.z0;
export const SPAWN = { x: 1.5, z: 12.5, yaw: 0.12 };

export const TABLE = { x: -8, z: -3, r: 3, h: 0.55, gear: 0.3, speed: 0.7 };
export const BOOTH = { x0: TABLE.x - 4.4, z0: TABLE.z - 4.2, z1: TABLE.z + 4.2, wall: 0.3, height: 3.2, slot: 1.25 };
export const CRANK = { x: TABLE.x + 3.9, y: 1.15, z: TABLE.z + 2.7, r: 0.42 };

export const SCALE = { x: 6.5, z: -7, arm: 1.25, pivot: 1.75, pan: 0.95, panR: 0.55, tilt: 0.22 };
export const HOUR = 10.4;
export const TOLERANCE = 0.7;
export const HOLD = 1.2;
export const CASE = { y: 2.05, r: 0.34, h: 0.62 };

export const CHUTE = { x: 9.5, z: 7.5, drop: 6.5, bin: 1.7, wall: 0.85 };
export const COUNTER = { x: -2.5, z: 6.5, w: 5, d: 1.1, h: 1.05 };
export const SHELVES = { x: 11.6, z0: -18, z1: 1, depth: 1.1, rows: [0.5, 1.4, 2.3] };
export const SIGN = { x: -3.5, z: END_Z + 1.6 };

export const VOID = { near: END_Z - 9, far: -405, shrink: 0.012 };
export const RETURN_AFTER = 2.4;
export const FALL = -7;

export const jugMass = (fill: number) => JUG.shellMass + fill * JUG.capacity * JUG.density;

export function balance(left: number, right: number) {
  return Math.abs(right - left) < TOLERANCE;
}

export function tiltFor(left: number, right: number) {
  return Math.max(-1, Math.min(1, (right - left) / 6)) * SCALE.tilt;
}

export function panAt(side: -1 | 1, tilt: number, out: Vector3) {
  return out.set(SCALE.x + side * SCALE.arm * Math.cos(tilt), SCALE.pan - side * SCALE.arm * Math.sin(tilt), SCALE.z);
}

export const pastEnd = (p: Vector3) => p.z < END_Z - 0.6 && (p.y < -0.6 || p.z < END_Z - 5);
export const lostOverboard = (p: Vector3) => p.y < -18;
export const atEdge = (p: Vector3) => p.z < END_Z + 3.2;
export const behindBooth = (p: Vector3) => p.x < TABLE.x - 0.2 && Math.abs(p.z - TABLE.z) < TABLE.r + 0.2;

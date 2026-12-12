import { Quaternion, Vector3 } from "three";

export interface Leg {
  from: Vector3;
  v0: Vector3;
  to: Vector3;
  v1: Vector3;
  time: number;
  turn: [Quaternion, Quaternion];
  pitch: [number, number];
}

export function along(leg: Leg, s: number, out = new Vector3()) {
  const s2 = s * s;
  const s3 = s2 * s;
  const T = leg.time;
  return out
    .copy(leg.from)
    .multiplyScalar(2 * s3 - 3 * s2 + 1)
    .addScaledVector(leg.v0, (s3 - 2 * s2 + s) * T)
    .addScaledVector(leg.to, 3 * s2 - 2 * s3)
    .addScaledVector(leg.v1, (s3 - s2) * T);
}

export const ease = (s: number) => s * s * (3 - 2 * s);

export function turnAt(leg: Leg, s: number, out = new Quaternion()) {
  return out.slerpQuaternions(leg.turn[0], leg.turn[1], ease(s));
}

export const pitchAt = (leg: Leg, s: number) => leg.pitch[0] + (leg.pitch[1] - leg.pitch[0]) * ease(s);

import * as THREE from "three";
import type { Handoff } from "../../../engine/handoff";
import { absolute, frameOf } from "../../../engine/portals";
import { GAP, LANDING, around } from "./site";

export const LAND_SECONDS = 3.4;
const FROM_SPACE = { out: 150, up: 170, push: 1.3 };

export interface Approach {
  t: number;
  seconds: number;
  from: THREE.Vector3;
  velocity: THREE.Vector3;
  to: THREE.Vector3;
}

export function approach(h: Handoff, eye: THREE.Vector3): Approach {
  if (h.edge === "berry-land") {
    const pose = absolute(frameOf("berry-land", "arcade"), h);
    return { t: 0, seconds: LAND_SECONDS, from: new THREE.Vector3(...pose.position), velocity: new THREE.Vector3(...pose.velocity), to: eye.clone() };
  }
  const from = new THREE.Vector3(...around(GAP.angle, LANDING.r + FROM_SPACE.out, FROM_SPACE.up));
  return { t: 0, seconds: LAND_SECONDS, from, velocity: eye.clone().sub(from).multiplyScalar(FROM_SPACE.push / LAND_SECONDS), to: eye.clone() };
}

export function fly(a: Approach, out: THREE.Vector3) {
  const s = Math.min(1, a.t / a.seconds);
  const s2 = s * s;
  const s3 = s2 * s;
  return out
    .copy(a.from)
    .multiplyScalar(2 * s3 - 3 * s2 + 1)
    .addScaledVector(a.velocity, (s3 - 2 * s2 + s) * a.seconds)
    .addScaledVector(a.to, -2 * s3 + 3 * s2);
}

import * as THREE from "three";
import type { Handoff } from "../../engine/handoff";
import { absolute, frameOf } from "../../engine/portals";
import { SPAWN } from "./layout";

const INTRO_APPROACH = 4.2;
const SETTLE = 1.8;
const FROM = new THREE.Vector3(36, 16, 44);
const GATE = new THREE.Vector3(0, 1.62, 11);
const GATE_AIM = new THREE.Vector3(0, 1.62, 0);
const GATE_VEL = new THREE.Vector3(0, 0, -2.5);
const END = new THREE.Vector3(SPAWN.pos[0], 1.62, SPAWN.pos[2]);
const STILL = new THREE.Vector3();
const AHEAD = 20;

const smooth = (u: number) => u * u * (3 - 2 * u);

function hermite(out: THREE.Vector3, p0: THREE.Vector3, v0: THREE.Vector3, p1: THREE.Vector3, v1: THREE.Vector3, span: number, u: number) {
  const u2 = u * u;
  const u3 = u2 * u;
  return out
    .copy(p0)
    .multiplyScalar(2 * u3 - 3 * u2 + 1)
    .addScaledVector(v0, (u3 - 2 * u2 + u) * span)
    .addScaledVector(p1, -2 * u3 + 3 * u2)
    .addScaledVector(v1, (u3 - u2) * span);
}

export function dockPath(arrival: Handoff | null, endYaw: number) {
  const start = arrival ? absolute(frameOf("station-dock", "station"), arrival) : null;
  const from = start ? new THREE.Vector3(...start.position) : FROM.clone();
  const vel = start ? new THREE.Vector3(...start.velocity) : STILL;
  const aim = start ? from.clone().addScaledVector(new THREE.Vector3(...start.look), AHEAD) : GATE.clone();
  const approach = start ? Math.min(INTRO_APPROACH, (2 * from.distanceTo(GATE)) / (vel.length() + GATE_VEL.length())) : INTRO_APPROACH;
  const end = approach + SETTLE;
  const endQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, endYaw, 0, "YXZ"));
  const gateQ = new THREE.Quaternion();
  const look = new THREE.Vector3();
  const place = (t: number, camera: THREE.Camera) => {
    if (t < approach) {
      const u = t / approach;
      hermite(camera.position, from, vel, GATE, GATE_VEL, approach, u);
      camera.lookAt(look.lerpVectors(aim, GATE_AIM, smooth(u)));
      return;
    }
    const u = Math.min(1, (t - approach) / SETTLE);
    hermite(camera.position, GATE, GATE_VEL, END, STILL, SETTLE, u);
    camera.quaternion.slerpQuaternions(gateQ, endQ, smooth(u));
  };
  return { approach, end, place };
}

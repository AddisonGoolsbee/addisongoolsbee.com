import * as THREE from "three";
import { GRAVITY } from "../moon/terrain";
import { Builder, color } from "./geo";
import { MOON_SCALE } from "./moonBelow";
import { meshOf } from "./parts";

export const SEAT_EYE = new THREE.Vector3(-8.05, 1.2, -33);
export const SEAT_YAW = -Math.PI / 2;
export const SEAT_PITCH = -0.12;
export const SETTLE = 0.9;
export const RELEASE = 1.8;
export const HANDOFF = 6;
const TILT = 0.7;
const TILT_TIME = 1.6;
const CENTER = new THREE.Vector3(-7.3, 1.2, -33);
const SLIDE = 3;
const FALL = GRAVITY * MOON_SCALE;
const DRIFT = (2 * SLIDE) / (RELEASE - SETTLE);

const SHELL = color("#ff4d6d");
const SHELL_DIM = color("#b23a55");
const RIM = color("#363d52");

function cage() {
  const b = new Builder();
  const [x0, x1, y1, z0, z1] = [-8.6, -6.0, 2.4, -34, -32];
  b.box([x0, -0.06, z0], [x1, 0, -33.6], SHELL_DIM, 0, 0);
  b.box([x0, -0.06, -32.4], [x1, 0, z1], SHELL_DIM, 0, 0);
  b.box([x0, -0.06, -33.6], [-7.4, 0, -32.4], SHELL_DIM, 0, 0);
  b.box([-6.4, -0.06, -33.6], [x1, 0, -32.4], SHELL_DIM, 0, 0);
  b.box([x0, y1, z0], [x1, y1 + 0.06, -33.5], SHELL_DIM, 0, 0);
  b.box([x0, y1, -32.5], [x1, y1 + 0.06, z1], SHELL_DIM, 0, 0);
  b.box([x0 - 0.06, 0, z0], [x0, y1, z1], SHELL, 0, 0);
  for (const z of [z0 - 0.06, z1]) {
    b.box([x0, 0, z], [x1, 0.75, z + 0.06], SHELL, 0, 0);
    b.box([x0, 1.95, z], [x1, y1, z + 0.06], SHELL, 0, 0);
    for (const x of [x0, -7.3, x1 - 0.12]) b.box([x, 0.75, z], [x + 0.12, 1.95, z + 0.06], RIM, 0, 0);
  }
  for (const x of [-7.4, -6.4]) b.box([x - 0.04, -0.06, -33.6], [x + 0.04, 0.01, -32.4], RIM, 0, 0);
  return meshOf(b);
}

export function createPodRig(scene: THREE.Scene) {
  const rig = new THREE.Group();
  rig.position.copy(CENTER);
  scene.add(rig);
  rig.updateMatrixWorld();
  const shell = cage();
  shell.visible = false;
  rig.attach(shell);
  const shift = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const seat = SEAT_EYE.clone().sub(CENTER);
  return {
    rig,
    velocity,
    board(parts: THREE.Object3D[]) {
      for (const p of parts) rig.attach(p);
      shell.visible = true;
    },
    step(t: number) {
      if (t < SETTLE) {
        shift.set(0, 0, 0);
        velocity.set(0, 0, 0);
      } else if (t < RELEASE) {
        const u = (t - SETTLE) / (RELEASE - SETTLE);
        shift.set(-SLIDE * u * u, 0, 0);
        velocity.set(-DRIFT * u, 0, 0);
      } else {
        const f = t - RELEASE;
        shift.set(-SLIDE - DRIFT * f, -0.5 * FALL * f * f, 0);
        velocity.set(-DRIFT, -FALL * f, 0);
      }
      const u = Math.min(1, Math.max(0, (t - RELEASE) / TILT_TIME));
      rig.position.copy(CENTER).add(shift);
      rig.rotation.z = -TILT * u * u * (3 - 2 * u);
      rig.updateMatrixWorld();
      return shift;
    },
    eye: (out: THREE.Vector3) => rig.localToWorld(out.copy(seat)),
  };
}

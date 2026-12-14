import * as THREE from "three";
import { GRAVITY } from "../moon/terrain";
import { assemble, chamferBox, part, ring, rod, type RGB } from "../../engine/style/shapes";
import { Builder, color, type Bake } from "./geo";
import { buildExteriorPod, podHull } from "./exterior";
import { MOON_SCALE } from "./moonBelow";

export const SEAT_EYE = new THREE.Vector3(-8.05, 1.2, -33);
export const SEAT_YAW = -Math.PI / 2;
export const SEAT_PITCH = -0.12;
export const SETTLE = 0.9;
export const RELEASE = 1.8;
export const HANDOFF = 6;
export const TILT = 0.7;
export const HANDLE_TRAVEL = 0.55;
const TILT_TIME = 1.6;
export const CENTER = new THREE.Vector3(-7.3, 1.2, -33);
const SLIDE = 3;
const FALL = GRAVITY * MOON_SCALE;
const DRIFT = (2 * SLIDE) / (RELEASE - SETTLE);

const SHELL = color("#ff4d6d");
const SHELL_DIM = color("#b23a55");
const RIM = color("#363d52");
const SEAT = color("#ff4d6d");
const STEEL = color("#b9bcc6");
const SEAT_DIM = color("#b23a55");
const GLASS = color("#0e1838");
const HANDLE_AT = new THREE.Vector3(-7.0, 2.35, -33);
const HATCH_AT = new THREE.Vector3(-6.05, 1.1, -33);
const INSIDE: Bake = { lamps: [{ pos: [SEAT_EYE.x, SEAT_EYE.y + 0.9, SEAT_EYE.z], color: color("#fff4e2"), power: 1.1, range: 9 }], sky: color("#a3a7ba"), ground: color("#3a3e50") };

function baked(b: Builder, at?: THREE.Vector3) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.positions, 3));
  g.setAttribute("color", new THREE.BufferAttribute(b.bake(INSIDE, false), 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
  if (at) {
    g.translate(-at.x, -at.y, -at.z);
    mesh.position.copy(at);
  }
  return mesh;
}

const tone = (c: THREE.Color, k = 1): RGB => [c.r * k, c.g * k, c.b * k];

export function podSeat() {
  const b = new Builder();
  const parts = [
    part(chamferBox(0.5, 0.28, 0.08, 0.02), tone(RIM), { at: [-8.05, 0.14, -33.38] }),
    part(chamferBox(0.5, 0.28, 0.08, 0.02), tone(RIM), { at: [-8.05, 0.14, -32.62] }),
    part(chamferBox(0.55, 0.2, 0.96, 0.06), tone(SEAT), { at: [-8.025, 0.38, -33] }),
    part(chamferBox(0.22, 1.0, 0.96, 0.06), tone(SEAT, 0.92), { at: [-8.43, 0.99, -33], rot: [0, 0, -0.06] }),
    part(chamferBox(0.18, 0.3, 0.56, 0.05), tone(SEAT, 0.85), { at: [-8.47, 1.62, -33], rot: [0, 0, -0.06] }),
    part(chamferBox(0.08, 0.26, 0.3, 0.02), tone(RIM), { at: [-8.47, 1.42, -33] }),
  ];
  for (const z of [-1, 1]) {
    parts.push(part(chamferBox(0.5, 0.12, 0.1, 0.035), tone(SEAT_DIM), { at: [-8.02, 0.52, -33 + z * 0.46] }));
    parts.push(part(chamferBox(0.16, 0.86, 0.1, 0.035), tone(SEAT_DIM), { at: [-8.36, 1.02, -33 + z * 0.46], rot: [0, 0, -0.06] }));
    parts.push(part(chamferBox(0.02, 0.8, 0.07, 0.006), tone(RIM), { at: [-8.315, 1.0, -33 + z * 0.2], rot: [0, 0, -0.06] }));
  }
  const g = assemble(parts);
  b.add(g);
  g.dispose();
  return baked(b);
}

export function podHandle() {
  const b = new Builder();
  const at = HANDLE_AT;
  b.box([at.x - 0.04, at.y - 0.4, at.z - 0.04], [at.x + 0.04, at.y, at.z + 0.04], STEEL);
  b.box([at.x - 0.06, at.y - 0.48, at.z - 0.22], [at.x + 0.06, at.y - 0.4, at.z + 0.22], SEAT);
  return baked(b, at);
}

export function podHatch() {
  const b = new Builder();
  const { x, z } = HATCH_AT;
  const parts = [
    part(chamferBox(0.1, 2.2, 1.6, 0.02), tone(STEEL), { at: [x, 1.1, z], jitter: 0.03 }),
    part(chamferBox(0.11, 1.7, 1.12, 0.01), tone(STEEL, 0.86), { at: [x, 1.1, z], jitter: 0.03 }),
  ];
  for (const side of [-1, 1]) {
    parts.push(part(ring(0.2, 0.022, 6, 16), tone(RIM), { at: [x + side * 0.05, 1.5, z], rot: [0, Math.PI / 2, 0] }));
    parts.push(part(chamferBox(0.03, 0.34, 0.06, 0.01), tone(RIM), { at: [x + side * 0.06, 0.95, z - 0.5] }));
  }
  parts.push(part(rod(0.035, 0.36, 8), tone(RIM), { at: [x, 0.5, z + 0.78] }));
  parts.push(part(rod(0.035, 0.36, 8), tone(RIM), { at: [x, 1.7, z + 0.78] }));
  const g = assemble(parts);
  b.add(g);
  b.disc([x - 0.06, 1.5, z], [-1, 0, 0], 0.18, 12, GLASS);
  b.disc([x + 0.06, 1.5, z], [1, 0, 0], 0.18, 12, GLASS);
  g.dispose();
  return baked(b, HATCH_AT);
}

function cage() {
  const b = new Builder();
  const [x0, x1, y1, z0, z1] = [-8.6, -6.0, 2.4, -34, -32];
  const [lo, hi, n0, n1] = [0.23, 2.17, -33.77, -32.23];
  b.box([x0, -0.06, n0], [x1, 0, -33.6], SHELL_DIM, 0, 0);
  b.box([x0, -0.06, -32.4], [x1, 0, n1], SHELL_DIM, 0, 0);
  b.box([x0, -0.06, -33.6], [-7.4, 0, -32.4], SHELL_DIM, 0, 0);
  b.box([-6.4, -0.06, -33.6], [x1, 0, -32.4], SHELL_DIM, 0, 0);
  b.box([x0, y1, n0], [x1, y1 + 0.06, -33.5], SHELL_DIM, 0, 0);
  b.box([x0, y1, -32.5], [x1, y1 + 0.06, n1], SHELL_DIM, 0, 0);
  b.box([x0 - 0.06, 0, n0], [x0, y1, n1], SHELL, 0, 0);
  b.box([x0 - 0.06, lo, z0], [x0, hi, n0], SHELL, 0, 0);
  b.box([x0 - 0.06, lo, n1], [x0, hi, z1], SHELL, 0, 0);
  for (const [y, w] of [[0, lo], [y1, hi]] as [number, number][]) {
    b.tri([x0, y, n0], [x0, w, z0], [x0, w, n0], SHELL);
    b.tri([x0, y, n1], [x0, w, n1], [x0, w, z1], SHELL);
  }
  for (const [y, w] of [[0, lo], [y1, hi]] as [number, number][]) {
    for (const [n, z] of [[n0, z0], [n1, z1]] as [number, number][]) {
      b.quad([x0, y, n], [x1, y, n], [x1, w, z], [x0, w, z], SHELL_DIM);
      b.quad([x0, y, n], [x0, w, z], [x1, w, z], [x1, y, n], SHELL_DIM);
    }
  }
  for (const z of [z0 - 0.06, z1]) {
    b.box([x0, lo, z], [x1, 0.75, z + 0.06], SHELL, 0, 0);
    b.box([x0, 1.95, z], [x1, hi, z + 0.06], SHELL, 0, 0);
    for (const x of [x0, -7.3, x1 - 0.12]) b.box([x, 0.75, z], [x + 0.12, 1.95, z + 0.06], RIM, 0, 0);
  }
  for (const x of [-7.4, -6.4]) b.box([x - 0.04, -0.06, -33.6], [x + 0.04, 0.01, -32.4], RIM, 0, 0);
  return baked(b);
}

export function buildPodModel() {
  const group = new THREE.Group();
  const shell = buildExteriorPod();
  for (const part of [shell, cage(), podSeat()]) {
    part.geometry.translate(-CENTER.x, -CENTER.y, -CENTER.z);
    group.add(part);
  }
  const handle = podHandle();
  handle.position.sub(CENTER).y -= HANDLE_TRAVEL;
  const hinge = new THREE.Group();
  hinge.position.set(HATCH_AT.x + 0.05, HATCH_AT.y, HATCH_AT.z + 0.8).sub(CENTER);
  const hatch = podHatch();
  hatch.position.set(-0.05, 0, -0.8);
  hinge.add(hatch);
  group.add(handle, hinge);
  const hull = podHull().translate(-CENTER.x, -CENTER.y, -CENTER.z);
  return { group, shell, hinge, hull };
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

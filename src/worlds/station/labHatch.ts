import * as THREE from "three";
import { frameOf } from "../../engine/portals";
import { Builder, color } from "./geo";
import { labelPlate, meshOf } from "./parts";
import { HATCH_H, HATCH_OPEN as OPEN, HATCH_W, TUBE } from "./passage";
import { DARK, TRIM, type Collider } from "./shell";
import { tapper } from "./tap";
import type { Target } from "./targets";

const YAW = (-3 * Math.PI) / 4;

const frame = frameOf("lab", "station");
const out = new THREE.Vector3(...frame.forward);
const MOUTH = new THREE.Vector3(...frame.origin).addScaledVector(out, -TUBE);

const LAB_FLOOR = color("#303f6f");
const LAB_WALL = color("#121838");
const LAB_DOOR = color("#115e59");
const TUBE_WALL = color("#c8c9cf");
const TUBE_FLOOR = color("#3f4562");

export function createLabHatch(scene: THREE.Scene, hooks: { play(cue: "clunk" | "click"): void; open: boolean }) {
  const root = new THREE.Group();
  root.position.copy(MOUTH);
  root.rotation.y = YAW;
  scene.add(root);

  const w = HATCH_W / 2;
  const b = new Builder();
  b.box([-w - 0.08, 0, -TUBE], [-w, HATCH_H, 0], TUBE_WALL, 0, 0.02);
  b.box([w, 0, -TUBE], [w + 0.08, HATCH_H, 0], TUBE_WALL, 0, 0.02);
  b.box([-w - 0.08, HATCH_H, -TUBE], [w + 0.08, HATCH_H + 0.08, 0], TUBE_WALL, 0, 0.02);
  b.box([-w, 0, -TUBE], [w, 0.02, 0], TUBE_FLOOR, 0, 0.02);
  for (const z of [-0.6, -1.4, -2.1]) b.box([-w, HATCH_H - 0.06, z - 0.05], [w, HATCH_H, z + 0.05], TRIM, 0.4, 0);
  b.box([-w - 0.16, 0, -0.02], [-w, HATCH_H + 0.16, 0.2], TRIM);
  b.box([w, 0, -0.02], [w + 0.16, HATCH_H + 0.16, 0.2], TRIM);
  b.box([-w - 0.16, HATCH_H, -0.02], [w + 0.16, HATCH_H + 0.16, 0.2], DARK);
  const end = -TUBE;
  b.box([-w - 0.12, 0, end - 0.12], [-w, 2.3, end], LAB_DOOR);
  b.box([w, 0, end - 0.12], [w + 0.12, 2.3, end], LAB_DOOR);
  b.box([-w - 0.12, 2.3, end - 0.12], [w + 0.12, 2.42, end], LAB_DOOR);
  b.box([-1.8, -0.02, end - 3], [1.8, 0, end], LAB_FLOOR, 0, 0);
  b.box([-1.8, 0, end - 3.1], [1.8, 3, end - 3], LAB_WALL, 0, 0);
  b.box([-1.9, 0, end - 3], [-1.8, 3, end], LAB_WALL, 0, 0);
  b.box([1.8, 0, end - 3], [1.9, 3, end], LAB_WALL, 0, 0);
  b.box([-1.8, 3, end - 3], [1.8, 3.1, end], LAB_WALL, 0, 0);
  b.box([-1.8, 2.3, end - 0.02], [1.8, 3, end], LAB_WALL, 0, 0);
  b.box([-1.8, 0, end - 0.02], [-w - 0.12, 2.3, end], LAB_WALL, 0, 0);
  b.box([w + 0.12, 0, end - 0.02], [1.8, 2.3, end], LAB_WALL, 0, 0);
  for (const x of [-1.2, 0, 1.2]) b.box([x - 0.02, 0, end - 3], [x + 0.02, 0.006, end], color("#1d9a8f"), 0.5, 0);
  b.box([-0.5, 2.85, end - 2.2], [0.5, 2.9, end - 1.6], color("#ffd08a"), 1, 0);
  root.add(meshOf(b));
  const labDoor = new THREE.Mesh(new THREE.BoxGeometry(HATCH_W, 2.3, 0.08), new THREE.MeshLambertMaterial({ color: "#115e59", flatShading: true }));
  labDoor.position.set(-w + 0.04, 1.15, end - 0.7);
  labDoor.rotation.y = Math.PI / 2 - 0.3;
  root.add(labDoor);

  const sign = labelPlate("LAB", 0.7, 0.24, { bg: "#115e59", fg: "#fff5dc", size: 0.7 });
  sign.position.set(0, HATCH_H + 0.36, 0.205);
  root.add(sign);

  const hinge = new THREE.Group();
  hinge.position.set(-w, 0, 0.1);
  root.add(hinge);
  const doorB = new Builder();
  doorB.box([0, 0.02, -0.03], [HATCH_W, HATCH_H - 0.02, 0.03], color("#2fc6b3"));
  doorB.box([0.5, 1.2, 0.03], [0.9, 1.6, 0.05], color("#0e1838"), 0.2, 0);
  doorB.box([HATCH_W - 0.22, 0.95, 0.03], [HATCH_W - 0.1, 1.15, 0.09], color("#ffcf3f"));
  const door = meshOf(doorB);
  hinge.add(door);
  const swing = { open: hooks.open ? 1 : 0, vel: 0 };
  hinge.rotation.y = swing.open * OPEN;

  const local = (c: [number, number, number], half: [number, number, number]): Collider => {
    const p = new THREE.Vector3(...c).applyAxisAngle(new THREE.Vector3(0, 1, 0), YAW).add(MOUTH);
    return { center: [p.x, p.y, p.z], half, yaw: YAW };
  };
  const colliders: Collider[] = [
    local([-w - 0.04, HATCH_H / 2, -TUBE / 2], [0.04, HATCH_H / 2, TUBE / 2]),
    local([w + 0.04, HATCH_H / 2, -TUBE / 2], [0.04, HATCH_H / 2, TUBE / 2]),
    local([0, HATCH_H + 0.04, -TUBE / 2], [w + 0.08, 0.04, TUBE / 2]),
    local([0, 1.2, end - 0.06], [w, 1.2, 0.06]),
  ];

  const axis = new THREE.Vector3(0, 1, 0);
  const hingeAt = new THREE.Vector3();
  hinge.getWorldPosition(hingeAt);
  const tap = tapper(0.03);
  let held = false;
  const targets: Target[] = [
    {
      id: "lab-hatch",
      label: () => "Hatch",
      meshes: [door],
      grip: {
        motion: { kind: "turn", axis, center: hingeAt },
        start: () => {
          tap.start();
          held = true;
        },
        move: (angle) => {
          tap.move(angle);
          const before = swing.open;
          swing.open = Math.min(1, Math.max(0, before + angle / OPEN));
          swing.vel = 0;
          if (before < 0.98 && swing.open >= 0.98) hooks.play("clunk");
          return (swing.open - before) * OPEN;
        },
        end: () => {
          held = false;
          if (!tap.tapped()) return;
          swing.vel = swing.open > 0.5 ? -2.4 : 2.4;
          hooks.play("click");
        },
      },
    },
  ];

  const doorPose = new THREE.Vector3();
  const doorQuat = new THREE.Quaternion();
  return {
    colliders,
    targets,
    door,
    get open() {
      return swing.open > 0.6;
    },
    depth(p: THREE.Vector3) {
      return tmp.copy(p).sub(MOUTH).dot(out);
    },
    across(p: THREE.Vector3) {
      return Math.abs(tmp.copy(p).sub(MOUTH).dot(side));
    },
    pose() {
      door.updateWorldMatrix(true, false);
      door.localToWorld(doorPose.set(HATCH_W / 2, HATCH_H / 2, 0));
      door.getWorldQuaternion(doorQuat);
      return { position: doorPose, quaternion: doorQuat };
    },
    update(dt: number) {
      if (!held && swing.vel !== 0) {
        swing.open = Math.min(1, Math.max(0, swing.open + swing.vel * dt));
        if (swing.open === 0 || swing.open === 1) {
          swing.vel = 0;
          hooks.play("clunk");
        }
      }
      hinge.rotation.y = swing.open * OPEN;
    },
  };
}

const tmp = new THREE.Vector3();
const side = new THREE.Vector3(0, 1, 0).cross(out).normalize();

import * as THREE from "three";
import { Builder, color, hash, litMaterial } from "./geo";
import { ARCHIVE, aroundArchive } from "./layout";
import { TUBE_ANGLE } from "./tube";

export const STONE_ANGLE = TUBE_ANGLE + 10;
const W = 0.5;
const H = 0.36;
const D = 0.16;
const Y = 0.92;

export function createStone() {
  const spot = aroundArchive(STONE_ANGLE, ARCHIVE.r - 0.04);
  const group = new THREE.Group();
  group.position.set(spot.x, 0, spot.z);
  group.rotation.y = spot.facing;

  const b = new Builder();
  const tone = color("#b9ae98");
  b.box([-W / 2, Y - H / 2, 0], [W / 2, Y + H / 2, D], tone, { jitter: 0.05 });
  const crack = color("#3b3428");
  const path: [number, number][] = [
    [-0.2, 0.12],
    [-0.08, 0.04],
    [-0.1, -0.06],
    [0.04, -0.1],
    [0.12, 0.02],
    [0.22, -0.03],
  ];
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, y0] = path[i];
    const [x1, y1] = path[i + 1];
    b.box([Math.min(x0, x1) - 0.008, Y + Math.min(y0, y1) - 0.008, D], [Math.max(x0, x1) + 0.008, Y + Math.max(y0, y1) + 0.008, D + 0.004], crack);
  }
  const block = new THREE.Mesh(b.geometry(), litMaterial());
  group.add(block);

  const hole = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.04, H - 0.04), new THREE.MeshBasicMaterial({ color: "#0c0b10" }));
  hole.position.set(0, Y, 0.01);
  hole.visible = false;
  group.add(hole);

  const shards = Array.from({ length: 5 }, (_, i) => {
    const sb = new Builder();
    const s = 0.07 + hash(i, 7) * 0.05;
    sb.box([-s, -s * 0.7, -s * 0.8], [s, s * 0.7, s * 0.8], tone.clone().multiplyScalar(0.9 + hash(i, 8) * 0.2), { jitter: 0.2 });
    const mesh = new THREE.Mesh(sb.geometry(), litMaterial());
    return { mesh, size: [s * 2, s * 1.4, s * 1.6] as [number, number, number], at: new THREE.Vector3(-0.16 + (i % 3) * 0.16, Y - 0.08 + Math.floor(i / 3) * 0.16, D + 0.06) };
  });

  let broken = false;
  return {
    group,
    pick: block,
    get broken() {
      return broken;
    },
    front: () => group.localToWorld(new THREE.Vector3(0, Y, D + 0.22)),
    outward: () => new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion),
    shatter() {
      broken = true;
      block.visible = false;
      hole.visible = true;
      return shards.map((s) => ({ ...s, at: group.localToWorld(s.at.clone()) }));
    },
  };
}

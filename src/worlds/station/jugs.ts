import * as THREE from "three";
import type { World } from "../../engine/physics3d";
import { createJug, type Jug } from "../../engine/props/jug";
import type { V3 } from "./layout";

interface Spot {
  at: V3;
  fill: number;
  capped: boolean;
  tilt?: [V3, number];
}

export const JUG_SPOTS: Spot[] = [
  { at: [2.0, 0, -25.0], fill: 1, capped: true },
  { at: [2.0, 0.537, -25.0], fill: 0.7, capped: true },
  { at: [2.75, 0, -24.45], fill: 0.55, capped: false },
  { at: [-3.8, 0, -9.7], fill: 0.25, capped: false },
  { at: [15.5, 3.1, -22.5], fill: 0.6, capped: false, tilt: [[1, 0, 0.4], 1.1] },
  { at: [18.6, 4.4, -16.8], fill: 1, capped: true, tilt: [[0, 0, 1], 0.6] },
  { at: [12.8, 1.8, -25.6], fill: 0.35, capped: false, tilt: [[0.3, 0, 1], 2.4] },
];

export function createJugs(world: World, scene: THREE.Object3D): Jug[] {
  return JUG_SPOTS.map((s, i) =>
    createJug(world, scene, {
      position: new THREE.Vector3(...s.at),
      quaternion: s.tilt ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...s.tilt[0]).normalize(), s.tilt[1]) : undefined,
      fill: s.fill,
      capped: s.capped,
      name: `station-jug-${i}`,
    }),
  );
}

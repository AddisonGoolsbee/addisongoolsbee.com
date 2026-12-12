import { HATCH_SHAFT } from "../../engine/props/hatchShaft";

export type V3 = [number, number, number];

export const EYE = 1.6;

export const ANTE = { r: 6.8, walk: 6.1, wallTop: 3.6, ceiling: 5.6 };
export const SHAFT = { r: HATCH_SHAFT.radius, hatch: 27, rungX: HATCH_SHAFT.rung.radius, rail: HATCH_SHAFT.rung.size[2] / 2 + 0.03 };
export const FACE_Z = -5.6;
export const DOOR = { y: 2.1, z: -5.75, r: 2.0, depth: 0.6, hingeX: -2.05, frameR: 2.6 };
export const DOOR_FRONT = DOOR.z + DOOR.depth / 2;
export const TUNNEL = { r: 2.35, x0: -1.1, x1: 1.1, z0: -8.5, z1: -5.0 };
export const ARCHIVE = { x: 0, z: -16.6, r: 8.6, walk: 8.0, rock: 9.5, wallTop: 3.4, ceiling: 7.6 };
export const ARCADE_ANGLE = 150;
export const VERSION_ANGLES = [-108, -54, 0, 54, 108];
export const TUNNEL_HALF = 12;

export const deg = (d: number) => (d * Math.PI) / 180;

export function aroundArchive(angleDeg: number, radius: number) {
  const a = deg(angleDeg);
  return { x: ARCHIVE.x + Math.sin(a) * radius, z: ARCHIVE.z - Math.cos(a) * radius, facing: -a };
}

export const FACE_BLOCKS = [
  { x0: -7, x1: TUNNEL.x0, z0: -6.6, z1: -5.35 },
  { x0: TUNNEL.x1, x1: 7, z0: -6.6, z1: -5.35 },
];

export const COLUMN = { x: -2.6, z: -0.65, r: 0.34 };
export const CRATES: { min: V3; max: V3 }[] = [
  { min: [-4.1, 0, 0.35], max: [-3.0, 1.1, 1.45] },
  { min: [-3.85, 1.1, 0.55], max: [-3.1, 1.85, 1.3] },
  { min: [-2.75, 0, 1.85], max: [-2.05, 0.7, 2.55] },
];
export const LOOSE_CRATES: { id: string; at: V3; size: number }[] = [
  { id: "crate-low", at: [4.7, 0.3, 1.2], size: 0.6 },
  { id: "crate-top", at: [4.68, 0.83, 1.22], size: 0.46 },
];
export const SLAB = { x: -5.6, z0: -3.3, z1: 3.3, y1: 4.2 };
export const PEDESTAL_R = 0.6;
export const CABINET = { w: 1.2, h: 2.2, y0: 0.1, depth: 1.4, front: 0.75 };

const inArchive = (angle: number, r: number): V3 => {
  const p = aroundArchive(angle, r);
  return [p.x, 0, p.z];
};

export const JUGS: { id: string; at: V3; fill: number; capped: boolean }[] = [
  { id: "jug-prints", at: [2.8, 0, 3.6], fill: 1, capped: true },
  { id: "jug-crate", at: [-3.45, 1.85, 0.9], fill: 0.8, capped: false },
  { id: "jug-column", at: [-1.75, 0, 2.3], fill: 1, capped: true },
  { id: "jug-board", at: inArchive(-136, 6.9), fill: 0.55, capped: false },
  { id: "jug-shelf", at: inArchive(-28, 7.0), fill: 0.3, capped: true },
  { id: "jug-tube", at: inArchive(82, 7.2), fill: 1, capped: true },
];

import { Vector3 } from "three";

export const DEG = Math.PI / 180;

export const ROOM = {
  radius: 7,
  wall: 2.6,
  apex: 6.1,
  sides: 24,
};

export const at = (angle: number, r: number, y = 0) => new Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);
export const facing = (angle: number) => angle + Math.PI;

export const DOOR = { angle: 0, width: 0.9, height: 2.05 };
export const SPAWN = new Vector3(0, 0, 5.5);

export const POND = { x: 0.3, z: -0.9, radius: 1.85, rim: 0.42, water: 0.3 };
export const TREE = { x: -3.7, z: -2.3 };
export const CHIMES = new Vector3(-1.9, 3.55, -2.4);
export const SPOUT = { x: POND.x - 1.35, z: POND.z + 1.05 };
export const NEIGHBOR = { x: 2.55, z: 0.15, face: -2.1 };
export const EVIDENCE = { angle: 102 * DEG, height: 1.55 };
export const CAIRN = { x: -2.9, z: 1.4 };
export const READING = { angle: -105 * DEG };
export const SHELF = { angle: -62 * DEG, r: 6.72 };
export const HOOKS = { angle: -24 * DEG, r: 6.93 };
export const SLIPPERS = { angle: -11 * DEG, r: 6.35, turn: 0.08 };
export const DOORSTEP = { x: 0.45, z: 5.55, face: -0.3 };
export const BED = { angle: 205 * DEG };
export const SAMPLER = { angle: 150 * DEG, height: 1.6 };

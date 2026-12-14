import { Vector3 } from "three";
import { CRATE_DOOR } from "../door";

export const FAR_NEIGHBOR = { x: 2.2, z: -0.6, face: -0.37 };
export const STAGE = { x: -3.3, z: -3.0, radius: 1.5, front: new Vector3(0.57, 0, 0.82).normalize() };
export const PHOTO_WALL = { angle: (228 * Math.PI) / 180, height: 1.5, off: 0.1 };
export const FAR_SPAWN = new Vector3(0, 0, CRATE_DOOR - 1.4);
export const CRATE = { door: CRATE_DOOR, width: 3.2, height: 2.9, depth: 5.5, wall: 0.3 };
export const EDGE_OF_WORLD = 34;
export const RING_CENTRE = new Vector3(0, -900, -300);
export const RING = { inner: 1450, outer: 1530, tilt: -0.55 };

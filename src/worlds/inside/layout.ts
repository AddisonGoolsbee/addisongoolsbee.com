import { Quaternion, Vector3 } from "three";
import { JUG } from "../../engine/props/jug";

export const G = 9.8;
export const R_WALL = 14;
export const R_WATER = 11;
export const OMEGA = Math.sqrt(G / R_WATER);
export const Z_BASE = -22;
export const Z_SHOULDER = 12;
export const Z_NECK = 26;
export const Z_CAP = 31;
export const R_NECK = 3.5;
export const JUG_SCALE = R_NECK / JUG.mouth.radius;
export const Z_WET = Z_SHOULDER + ((R_WALL - R_WATER) * (Z_NECK - Z_SHOULDER)) / (R_WALL - R_NECK);
export const SIDES = 20;
export const ROWS = 8;
export const TILE_DEPTH = 0.6;

export const CAP = {
  pitch: 0.32,
  turns: 2,
  seal: 0.4,
  radius: R_NECK - 0.04,
  thick: 0.4,
};

export const Z_MOUTH = Z_CAP + CAP.thick + 0.5;

export const BUBBLE = {
  radius: 1.5,
  speed: 1.7,
  every: 3.1,
  pop: 2.1,
  phi: 0.42,
  z: -6,
};

export const DROP_AT = new Vector3(0, 0, BUBBLE.z + 0.9);
export const COIN = { phi: -0.75, z: 3.5 };
export const SPAWN = { phi: -0.12, z: 3, yaw: 0.25, pitch: 0.38 };

export const radial = (phi: number, r: number, z: number, out = new Vector3()) => out.set(Math.sin(phi) * r, -Math.cos(phi) * r, z);
export const inward = (phi: number, out = new Vector3()) => out.set(-Math.sin(phi), Math.cos(phi), 0);
export const phiOf = (p: Vector3) => Math.atan2(p.x, -p.y);
export const rOf = (p: Vector3) => Math.hypot(p.x, p.y);
export const standing = (phi: number, out = new Quaternion()) => out.setFromUnitVectors(new Vector3(0, 1, 0), inward(phi));

export const angleBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export const tileWidth = () => 2 * R_WATER * Math.tan(Math.PI / SIDES) + 0.12;

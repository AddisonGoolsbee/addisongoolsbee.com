import { Vector3 } from "three";
import { frameOf } from "../../engine/portals";

export const ROOM = {
  radius: 7,
  thick: 0.4,
  wall: 4.6,
  apex: 7.6,
  oculus: 1.1,
  segments: 24,
  sill: 1.3,
  head: 3.9,
  floor: 0.2,
};

export const DOOR = { width: 1.8, height: 3, out: 8.9, porch: 10.4 };
export const WELL = { at: new Vector3(0, 0, -3.6), inner: 0.85, rim: 1.35, curb: 0.42, depth: 3.6 };
export const GROUND = { top: -6.5, radius: 130 };
export const PEDESTAL = { ring: 4.7, height: 1.1, show: 1.5 };

export const WINDOWS = [2, 6, 10, 12, 14, 18, 22];

export const segmentAngle = (i: number) => (i / ROOM.segments) * Math.PI * 2;

export const SPAWN = { feet: new Vector3(0, 0, 6.2), yaw: 0, pitch: -0.05 };
export const PORTRAIT_SPAWN = { feet: new Vector3(1.6, 0, 4), yaw: 0.97, pitch: -0.06 };
export const spawnFor = (aspect: number) => (aspect < 1 ? PORTRAIT_SPAWN : SPAWN);
export const DOOR_FRAME = frameOf("hall-door", "trophies");
export const WELL_FRAME = frameOf("hall-well", "trophies");
export const DROP_FRAME = frameOf("hall", "trophies");

export function pedestalSpots(count: number) {
  const left = Math.ceil(count / 2);
  const right = count - left;
  const side = (n: number, sign: number) =>
    Array.from({ length: n }, (_, i) => {
      const a = sign * (n === 1 ? Math.PI / 2 : 0.33 * Math.PI + (i / (n - 1)) * 0.38 * Math.PI);
      return { angle: a, at: new Vector3(Math.sin(a) * PEDESTAL.ring, 0, Math.cos(a) * PEDESTAL.ring) };
    });
  const l = side(left, -1);
  const r = side(right, 1);
  return Array.from({ length: count }, (_, i) => (i % 2 ? r[i >> 1] : l[i >> 1]));
}

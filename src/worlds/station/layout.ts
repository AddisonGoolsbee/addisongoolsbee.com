export type V3 = [number, number, number];

export interface Box {
  min: V3;
  max: V3;
}

export type Area = "airlock" | "spine" | "duct" | "nook" | "hub" | "cube" | "bay" | "deck";

const box = (min: V3, max: V3): Box => ({ min, max });

export const ROOMS: Record<Area, Box[]> = {
  airlock: [box([-1.5, 0, 0], [1.5, 2.8, 5]), box([-0.8, 0, 5], [0.8, 2.3, 8.4])],
  spine: [box([-1.3, 0, -14], [1.3, 2.7, 0])],
  duct: [box([-5, 0, -7.6], [-1.3, 1.1, -6.4]), box([-5, 0, -9], [-3.8, 1.1, -7.6])],
  nook: [box([-8, 0, -12.5], [-3, 2.3, -9])],
  hub: [box([-6, 0, -26], [6, 4.5, -14]), box([3.7, 0, -16.3], [6.5, 2.3, -13.5])],
  cube: [box([-9.4, 0, -21.2], [-6, 2.6, -18.8]), box([-17.4, 0, -24], [-9.4, 8, -16])],
  bay: [box([6, 0, -21.4], [9.4, 2.6, -18.6]), box([9.4, -1, -28], [23, 8, -12])],
  deck: [box([-1.2, 0, -29], [1.2, 2.6, -26]), box([-6, 0, -37], [6, 3.6, -29]), box([-8.6, 0, -34], [-6, 2.4, -32])],
};

export const CUBE = { min: [-17.4, 0, -24] as V3, max: [-9.4, 8, -16] as V3 };
export const CUBE_CENTER: V3 = [(CUBE.min[0] + CUBE.max[0]) / 2, 4, (CUBE.min[2] + CUBE.max[2]) / 2];
export const BAY = { min: [9.4, -1, -28] as V3, max: [23, 8, -12] as V3 };
export const HUB_CENTER: V3 = [0, 0, -20];
export const SPAWN = { pos: [0, 0, 3.6] as V3, yaw: 0 };
export const GARDEN_DOOR = { origin: [1.3, 0, -2.6] as V3, up: [0, 1, 0] as V3, forward: [1, 0, 0] as V3 };

export const inside = (b: Box, p: V3, pad = 0) =>
  p[0] >= b.min[0] - pad && p[0] <= b.max[0] + pad && p[1] >= b.min[1] - pad && p[1] <= b.max[1] + pad && p[2] >= b.min[2] - pad && p[2] <= b.max[2] + pad;

const ORDER: Area[] = ["airlock", "duct", "nook", "spine", "cube", "bay", "deck", "hub"];

export function areaAt(p: V3): Area | null {
  for (const area of ORDER) if (ROOMS[area].some((b) => inside(b, p, 0.05))) return area;
  return null;
}


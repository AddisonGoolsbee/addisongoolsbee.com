import { PLAYER_R } from "./layout";

export type Area =
  | { kind: "circle"; x: number; z: number; r: number }
  | { kind: "rect"; x0: number; x1: number; z0: number; z1: number };

export interface WalkMap {
  regions: Area[];
  blocks: Area[];
}

const inside = (a: Area, x: number, z: number, margin: number) =>
  a.kind === "circle"
    ? Math.hypot(x - a.x, z - a.z) <= a.r - margin
    : x >= a.x0 + margin && x <= a.x1 - margin && z >= a.z0 && z <= a.z1;

const touches = (a: Area, x: number, z: number, margin: number) =>
  a.kind === "circle"
    ? Math.hypot(x - a.x, z - a.z) < a.r + margin
    : x > a.x0 - margin && x < a.x1 + margin && z > a.z0 - margin && z < a.z1 + margin;

export const walkable = (map: WalkMap, x: number, z: number, r = PLAYER_R) =>
  map.regions.some((a) => inside(a, x, z, r)) && !map.blocks.some((b) => touches(b, x, z, r));

const TURNS = [0, 25, -25, 50, -50, 75, -75].map((d) => (d * Math.PI) / 180);

export function slide(map: WalkMap, x: number, z: number, dx: number, dz: number): [number, number] {
  for (const a of TURNS) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const mx = (dx * c - dz * s) * c;
    const mz = (dx * s + dz * c) * c;
    if (walkable(map, x + mx, z + mz)) return [x + mx, z + mz];
  }
  return [x, z];
}

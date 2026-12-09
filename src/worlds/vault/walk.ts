import {
  ANTE,
  ARCADE_ANGLE,
  ARCHIVE,
  aroundArchive,
  CABINET,
  COLUMN,
  CRATES,
  DOOR_APRON,
  FACE_BLOCKS,
  PEDESTAL_R,
  PLAYER_R,
  SWUNG_DOOR,
  TUNNEL,
  VERSION_ANGLES,
} from "./layout";
import { mushrooms } from "./puzzle";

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

export interface VaultWalkState {
  lockOpen: boolean;
  doorOpen: boolean;
  versionsOpen: boolean[];
  cabinetOpen: boolean;
}

export function vaultWalkMap(state: VaultWalkState): WalkMap {
  const regions: Area[] = [
    { kind: "circle", x: 0, z: 0, r: ANTE.walk },
    { kind: "circle", x: ARCHIVE.x, z: ARCHIVE.z, r: ARCHIVE.walk + 0.25 },
  ];
  if (state.doorOpen) regions.push({ kind: "rect", x0: TUNNEL.x0, x1: TUNNEL.x1, z0: ARCHIVE.z + ARCHIVE.walk - 1, z1: TUNNEL.z1 });
  state.versionsOpen.forEach((open, i) => {
    if (!open) return;
    for (const r of [8.3, 8.9, 9.5]) {
      const p = aroundArchive(VERSION_ANGLES[i], r);
      regions.push({ kind: "circle", x: p.x, z: p.z, r: 0.78 });
    }
  });
  if (state.cabinetOpen)
    for (const r of [7.6, 8.3, 9.0]) {
      const p = aroundArchive(ARCADE_ANGLE, r);
      regions.push({ kind: "circle", x: p.x, z: p.z, r: 0.75 });
    }
  const blocks: Area[] = [
    ...FACE_BLOCKS.map((b) => ({ kind: "rect" as const, ...b })),
    { kind: "rect", ...(state.lockOpen ? SWUNG_DOOR : DOOR_APRON) },
    { kind: "circle", x: COLUMN.x, z: COLUMN.z, r: COLUMN.r + 0.1 },
    ...CRATES.filter((c) => c.min[1] === 0).map((c) => ({ kind: "rect" as const, x0: c.min[0], x1: c.max[0], z0: c.min[2], z1: c.max[2] })),
    ...mushrooms.map((m) => ({ kind: "circle" as const, x: m.x, z: m.z, r: 0.3 })),
    { kind: "circle", x: ARCHIVE.x, z: ARCHIVE.z, r: PEDESTAL_R + 0.15 },
  ];
  const cab = aroundArchive(ARCADE_ANGLE, ARCHIVE.r);
  for (const s of [-1, 1]) {
    const local = { x: s * (CABINET.w / 2 + 0.25), z: CABINET.front + 0.15 };
    const c = Math.cos(cab.facing);
    const sn = Math.sin(cab.facing);
    blocks.push({ kind: "circle", x: cab.x + local.x * c + local.z * sn, z: cab.z - local.x * sn + local.z * c, r: 0.32 });
  }
  return { regions, blocks };
}

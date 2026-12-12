export type Zone = "rotunda" | "gallery" | "loft" | "back" | "roof" | "sign" | "cage";

export interface Slot {
  zone: Zone;
  at: [number, number, number];
  yaw: number;
}

export const AXIS = 0.8;
export const HALL = {
  x0: 10,
  x1: 30,
  part: 24,
  z0: AXIS - 4,
  z1: AXIS + 4,
  wall: 0.2,
  floor: 0.25,
  door: { z0: AXIS - 0.8, z1: AXIS + 0.8, h: 2.6 },
  loft: { y: 3, slab: 0.2, depth: 2.3, rail: 0.9, railW: 0.2 },
  roof: { y: 5.6, slab: 0.2, back: 0.5 },
  windows: { y0: 3.9, y1: 5.2 },
  catwalk: { x0: 22.4, x1: 23.6 },
  beams: [13, 16, 19, 22],
  beamW: 0.4,
  beamH: 0.4,
};
export const WELL = { z0: HALL.z0 + HALL.wall + HALL.loft.depth, z1: HALL.z1 - HALL.wall - HALL.loft.depth };
export const EAVES = { z0: WELL.z0 - HALL.roof.back, z1: WELL.z1 + HALL.roof.back };
export const BRIDGE = { x0: 6.2, x1: HALL.x0, z0: AXIS - 0.8, z1: AXIS + 0.8, slab: 0.2, rail: 0.8 };
export const SIGN_BOX = { x0: 16.7, x1: 17.9, z0: WELL.z0 + 0.5, z1: WELL.z0 + 1.3, y0: 4.3, y1: 4.6 };
export const BACK = {
  walk: { x0: HALL.part + HALL.wall / 2, x1: 28.4, z0: HALL.z0 + HALL.wall, z1: HALL.z0 + HALL.wall + 1.6 },
  stair: { x0: 28.4, x1: HALL.x1 - HALL.wall, steps: 12, rise: 0.25, tread: 0.3 },
  upper: { z0: HALL.z0 + HALL.wall + 0.2, z1: HALL.z0 + HALL.wall + 1.6, y1: 5.2 },
};
export const CAGE = { x0: 7, x1: 9.4, z0: AXIS - 3.4, z1: AXIS - 1.4, floor: -3.6, roof: -1.1, slab: 0.2, wall: 0.1, hole: { x: 8.75, z: AXIS - 2.4, sx: 1.1, sz: 1.2 } };
export const SIGN_TOP = { x0: -1.8, x1: 1.8, z0: -6.95, z1: -4.95, y: 4.45, slab: 0.14 };
export const GIRDER = { from: [HALL.x0 + 0.2, HALL.roof.y + HALL.roof.slab, HALL.z0 + 1.1] as const, to: [SIGN_TOP.x1 - 0.2, SIGN_TOP.y, SIGN_TOP.z0 + 0.5] as const, width: 0.42, thick: 0.12 };

const BACK_OFF = 0.46;
const PITCH = 1;
const north = HALL.z0 + HALL.wall + BACK_OFF;
const south = HALL.z1 - HALL.wall - BACK_OFF;
const row = (zone: Zone, xs: number[], y: number, z: number, yaw: number): Slot[] => xs.map((x) => ({ zone, at: [x, y, z], yaw }));
const span = (from: number, count: number) => Array.from({ length: count }, (_, k) => from + k * PITCH);

const galleryN = row("gallery", span(11, 12), 0, north, 0);
const galleryS = row("gallery", span(11, 12), 0, south, Math.PI);
const loftN = row("loft", span(11, 11), HALL.loft.y, north, 0);
const loftS = row("loft", span(11, 11), HALL.loft.y, south, Math.PI);
const backN = row("back", span(24.9, 4), 0, north, 0);
const backS = row("back", span(24.9, 4), 0, south, Math.PI);
const SPOTS: Slot[] = [
  { zone: "roof", at: [HALL.x0 + 1.4, HALL.roof.y + HALL.roof.slab, HALL.z0 + 1.15], yaw: -Math.PI / 2 },
  { zone: "sign", at: [0, SIGN_TOP.y, SIGN_TOP.z0 + BACK_OFF + 0.02], yaw: 0 },
  { zone: "cage", at: [CAGE.x0 + CAGE.wall + BACK_OFF, CAGE.floor, (CAGE.z0 + CAGE.z1) / 2], yaw: Math.PI / 2 },
];

function weave(...lists: Slot[][]) {
  const out: Slot[] = [];
  const queues = lists.map((l) => [...l]);
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) out.push(q.shift()!);
  return out;
}

export const SLOTS: Slot[] = [
  ...weave(galleryN.slice(0, 2), galleryS.slice(0, 2)),
  ...SPOTS,
  ...weave(galleryN.slice(2), galleryS.slice(2), loftN, loftS, backN, backS),
];

export const ROTUNDA_SLOTS = 3;

export interface Lure {
  id: string;
  at: [number, number, number];
  fill: number;
  capped: boolean;
}

export const SPOT_LURES: Lure[] = [
  { id: "jug-roof", at: [HALL.x0 + 3, HALL.roof.y + HALL.roof.slab, HALL.z0 + 1.6], fill: 1, capped: true },
  { id: "jug-sign", at: [SIGN_TOP.x0 + 0.5, SIGN_TOP.y, SIGN_TOP.z1 - 0.5], fill: 0.6, capped: true },
  { id: "jug-cage", at: [CAGE.x1 - 0.4, CAGE.floor, CAGE.z1 - 0.35], fill: 0.3, capped: false },
];

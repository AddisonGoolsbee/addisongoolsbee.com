import type { Hole, RoomSpec } from "./kit";

export const BOOTH_DOOR: [number, number] = [0.9, 2.15];
export const PEEP: [number, number] = [0.42, 0.42];
export const LAB_DOOR: [number, number] = [1.1, 2.3];
export const DOOR_W = 1.1;
export const DOOR_H = 2.3;
export const TINY = 0.25;

export const FOYER_HOLES = {
  lab: { wall: "w", at: 0, size: LAB_DOOR, trim: "gold" },
  corridor: { wall: "e", at: -2.6, size: [DOOR_W, DOOR_H], trim: "gold" },
  square: { wall: "n", at: -1.5, size: [DOOR_W, DOOR_H], trim: "gold" },
  watched: { wall: "s", at: 2.2, size: [DOOR_W, DOOR_H], trim: "gold" },
  sideways: { wall: "e", at: 2.6, size: [DOOR_W, DOOR_H], trim: "plum" },
} satisfies Record<string, Hole>;

export const DIMPLES: [number, number][] = [
  [0.7, 4.1],
  [3.7, 4.1],
];

export const FOYER: RoomSpec = {
  center: [0, 0, 0],
  size: [10, 4.2, 10],
  wall: "moonlit",
  floor: ["paper-dim", "dusk"],
  ceiling: "ink",
  holes: Object.values(FOYER_HOLES),
  band: { height: 1.1, tint: "turquoise", rail: "gold" },
};

export const BOOTH = { center: [1.4, 0, 0.6] as [number, number, number], half: 0.8, height: 2.75, wall: 0.12 };

export const HALL_HOLES = {
  front: { wall: "s", at: 0, size: BOOTH_DOOR, trim: "lagoon" },
  back: { wall: "n", at: 0, size: BOOTH_DOOR, trim: "lagoon" },
  corridor: { wall: "w", at: -5, size: [DOOR_W, DOOR_H], trim: "gold" },
  peep: { wall: "e", at: -3, size: PEEP, sill: 1.4 },
  burrow: { wall: "w", at: 6, size: [DOOR_W, DOOR_H], trim: "plum" },
  mouse: { wall: "e", at: 8, size: [DOOR_W * TINY, DOOR_H * TINY] },
  crack: { wall: "e", at: 10.6, size: [0.3, 0.46] },
} satisfies Record<string, Hole>;

export const NICHE = { x0: -14.7, x1: -13.4, z0: 10.0, z1: 11.2, h: 0.62 };

export const HALL: RoomSpec = {
  center: [-21, 0, 0],
  size: [12, 7.5, 26],
  wall: "dusk",
  floor: ["moonlit", "muted"],
  ceiling: "night",
  tile: 2,
  holes: Object.values(HALL_HOLES),
};

export const CORRIDOR_HOLES = {
  start: { wall: "n", at: 0, size: [DOOR_W, DOOR_H], trim: "gold" },
  end: { wall: "s", at: 0, size: [DOOR_W, DOOR_H], trim: "gold" },
} satisfies Record<string, Hole>;

export const CORRIDOR: RoomSpec = {
  center: [21, 0, 0],
  size: [1.7, 2.6, 40],
  wall: "paper-dim",
  floor: ["turquoise", "lagoon-deep"],
  ceiling: "ink",
  holes: Object.values(CORRIDOR_HOLES),
};

export const SKIP = { from: -16, to: 16 };
export const MIDDLE = 0;

export const BURROW_HOLES = {
  start: { wall: "n", at: 0, size: [DOOR_W, DOOR_H], trim: "plum" },
  end: { wall: "s", at: 0, size: [DOOR_W, DOOR_H] },
} satisfies Record<string, Hole>;

export const BURROW: RoomSpec = {
  center: [-30, 0, -24],
  size: [1.5, 2.5, 7],
  wall: "plum-deep",
  floor: ["plum", "dusk"],
  ceiling: "ink",
  tile: 0.5,
  holes: Object.values(BURROW_HOLES),
};

export const RING = { size: 9, lane: 1.6, height: 2.8, gate: -2 };

export const SQUARE_A_DOOR: Hole = { wall: "s", at: -RING.size / 2 + RING.lane / 2, size: [DOOR_W, DOOR_H], trim: "gold" };
export const SQUARE_B_DOOR: Hole = { wall: "n", at: -RING.size / 2 + RING.lane / 2, size: [DOOR_W, DOOR_H], trim: "gold" };

const ring = (center: [number, number, number], door: Hole, floor: [string, string]): RoomSpec => ({
  center,
  size: [RING.size, RING.height, RING.size],
  wall: "paper-dim",
  floor,
  ceiling: "ink",
  holes: [door],
  band: { height: 0.9, tint: "lagoon-deep", rail: "gold" },
});

export const SQUARE_A = ring([0, 0, -24], SQUARE_A_DOOR, ["paper-dim", "moonlit"]);
export const SQUARE_B = ring([0, 0, 24], SQUARE_B_DOOR, ["paper-dim", "moonlit"]);

export const STAIRS = { x: -42, width: 1.8, top: 3.6, steps: 20, run: 0.3, head: 3, landing: 3, foot: 3.5 };

export const OVERLOOK_HOLES = {
  entry: { wall: "n", at: 2, size: [DOOR_W, DOOR_H], trim: "gold" },
  window: { wall: "e", at: 0, size: [2.6, 1.6], sill: 1, trim: "gold" },
  picture: { wall: "s", at: -2.6, size: [0.7, 2.1], trim: "gold" },
} satisfies Record<string, Hole>;

export const OVERLOOK: RoomSpec = {
  center: [-42, 0, 22],
  size: [8, 5, 8],
  wall: "dusk",
  floor: ["night", "dusk"],
  ceiling: "ink",
  holes: Object.values(OVERLOOK_HOLES),
  band: { height: 1.2, tint: "plum-deep", rail: "gold" },
};

export const SHELF = { x: -5.45, y: 2.33, z: -4.3, size: [0.7, 2.1] as [number, number] };

export const WATCHED_HOLES = {
  entry: { wall: "n", at: -2.5, size: [DOOR_W, DOOR_H], trim: "gold" },
  exit: { wall: "s", at: 2.5, size: [DOOR_W, DOOR_H], trim: "gold" },
} satisfies Record<string, Hole>;

export const WATCHED: RoomSpec = {
  center: [22, 0, 34],
  size: [9, 3.4, 9],
  wall: "moonlit",
  floor: ["muted", "night"],
  ceiling: "ink",
  holes: Object.values(WATCHED_HOLES),
  band: { height: 1, tint: "dusk", rail: "turquoise" },
};

export const TORUS_HOLES = {
  n: { wall: "n", at: 0, size: [DOOR_W, DOOR_H], trim: "turquoise" },
  s: { wall: "s", at: 0, size: [DOOR_W, DOOR_H], trim: "turquoise" },
  e: { wall: "e", at: 0, size: [DOOR_W, DOOR_H], trim: "gold" },
  w: { wall: "w", at: 0, size: [DOOR_W, DOOR_H], trim: "gold" },
  entry: { wall: "n", at: -2, size: [DOOR_W, DOOR_H], trim: "plum" },
} satisfies Record<string, Hole>;

export const TORUS: RoomSpec = {
  center: [-22, 0, 40],
  size: [6, 3.2, 6],
  wall: "lagoon-deep",
  floor: ["lagoon", "lagoon-deep"],
  ceiling: "ink",
  holes: Object.values(TORUS_HOLES),
};

export const SIDEWAYS = { center: [0, -20, 0] as [number, number, number], size: [6, 6, 12] as [number, number, number], steps: 8, rise: 0.3, tread: 0.4, reach: 1.5 };
export const SIDEWAYS_TOP = SIDEWAYS.steps * SIDEWAYS.rise;

const sw = SIDEWAYS.size;
export const SIDEWAYS_HOLES = {
  entry: { wall: "n", at: -sw[0] / 2 + DOOR_H / 2, size: [DOOR_H, DOOR_W], sill: (sw[1] - DOOR_W) / 2 },
  exit: { wall: "s", at: -sw[0] / 2 + SIDEWAYS_TOP + DOOR_H / 2, size: [DOOR_H, DOOR_W], sill: (SIDEWAYS.reach - DOOR_W) / 2 },
} satisfies Record<string, Hole>;

export const SIDEWAYS_ROOM: RoomSpec = {
  center: SIDEWAYS.center,
  size: SIDEWAYS.size,
  wall: "dusk",
  floor: ["paper-dim", "plum-deep"],
  ceiling: "night",
  holes: Object.values(SIDEWAYS_HOLES),
  band: { height: 0.9, tint: "plum", rail: "gold" },
};

export const MIRROR = { size: [2.4, 2.8] as [number, number] };

const mirrorHoles = (exit: boolean): Hole[] => [
  { wall: "w", at: 0, size: [DOOR_W, DOOR_H], trim: "gold" },
  { wall: "e", at: 0, size: MIRROR.size, trim: "gold" },
  ...(exit ? [{ wall: "s", at: -2, size: [DOOR_W, DOOR_H], trim: "gold" } satisfies Hole] : []),
];

const mirrorRoom = (center: [number, number, number], exit: boolean): RoomSpec => ({
  center,
  size: [8, 3.6, 8],
  wall: "moonlit",
  floor: ["lagoon-deep", "night"],
  ceiling: "ink",
  holes: mirrorHoles(exit),
  band: { height: 1, tint: "turquoise", rail: "gold" },
});

export const MIRROR_A = mirrorRoom([38, 0, -32], false);
export const MIRROR_B = mirrorRoom([-10, 0, -44], true);

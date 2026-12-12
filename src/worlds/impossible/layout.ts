import type { Hole, RoomSpec } from "./kit";

export const BOOTH_DOOR: [number, number] = [0.9, 2.15];
export const PEEP: [number, number] = [0.42, 0.42];
export const LAB_DOOR: [number, number] = [1.1, 2.3];
export const DOOR_W = 1.1;
export const DOOR_H = 2.3;

export const FOYER_HOLES = {
  lab: { wall: "w", at: 0, size: LAB_DOOR, trim: "gold" },
  corridor: { wall: "e", at: -2.6, size: [DOOR_W, DOOR_H], trim: "gold" },
} satisfies Record<string, Hole>;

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
} satisfies Record<string, Hole>;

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

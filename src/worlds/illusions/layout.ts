import { Matrix4, Vector3 } from "three";

export const LEVEL = { l0: -4, l1: 0, shop: 3.4, balcony: 6.6, l3: 11.325 };
export const SLAB = 0.2;
export const SHELL = { x0: -12, x1: 12, z0: -24, z1: 0, bottom: -4.4, top: 15.6, wall: 0.3 };
export const IN = 0.15;
export const EYE = 1.62;
export const GRAVITY = 9.8;

export const GANGWAY = { x: 6.3, w: 0.9, z0: IN, z1: 6.05 };
export const RAIL_GAP = { x0: 5.75, x1: 6.85 };

export const LOFT = { x0: -11.85, x1: 11.85, z0: -12, z1: -IN, y: LEVEL.l3, ceiling: SHELL.top - SLAB };
export const SPOT = new Vector3(8.6, LEVEL.l3, -3.1);
export const TRAP = 1.3;
export const IMAGE = { toward: new Vector3(-7.5, LEVEL.l3 + 2.4, -9.4), distance: 9, height: 4.4 };

export const SHOP = { x0: -1.5, x1: 11.85, z0: -12, z1: -IN, y: LEVEL.shop, ceiling: LEVEL.l3 - 0.25 };
export const BALCONY = { x0: -1.5, x1: 2.4, y: LEVEL.balcony };
export const BENCH = new Vector3(10.4, LEVEL.shop, -9.4);
export const LEDGE = { x0: -1.4, x1: -0.15, z0: -3.4, z1: -0.4, y: 9.72 };

export const PEEP = new Vector3(-1.08, LEVEL.balcony + EYE, -7.2);
export const WINDOW = { w: 0.8, h: 0.6 };
export const AMES = { width: 5, front: 0.5, depth: 6.4, below: EYE, above: 0.84, deep: 1.45, shallow: 0.72 };
export const AMES_DOOR = { z0: -10.45, z1: -9.3, h: 2.2 };
export const ATTIC = { x0: -10.9, x1: -1.6, z0: -11.4, z1: -0.4, y: 9.72, slab: 0.15 };

export const HALL = { x0: -11.85, x1: 11.85, z0: -6.5, z1: -IN, y: LEVEL.l1, ceiling: LEVEL.shop - SLAB };
export const PAINTED = { x0: -5.2, x1: -2.8 };
export const HOLE = { x0: 1.6, x1: 3.6, depth: 1.6 };
export const VANTAGE = { pit: new Vector3(-9.4, LEVEL.l1 + EYE, -3.3), hole: new Vector3(-1.9, LEVEL.l1 + EYE, -3.3) };
export const DOWNSTAIR = { x0: -11.85, x1: -10.6, z: -9.1, steps: 16 };

export const CELLAR = { x0: 0.2, x1: 11.85, z0: -6.5, z1: -IN, y: LEVEL.l0, ceiling: LEVEL.l1 - SLAB };
export const UPSTAIR = { x: 6.4, z0: -6.35, z1: -4.85, steps: 11, run: 0.3 };
export const EXIT = { x: 8.5, w: 1.15, h: 2.3 };
export const DECK = { x: EXIT.x, w: 1.6, z0: IN, z1: 4.05 };

export const LAMPS = [
  { at: new Vector3(6.3, 14.6, -1.4), tint: "#ffd98a", power: 0.75, radius: 10 },
  { at: new Vector3(-8, 15, -9), tint: "#6fa8ff", power: 0.45, radius: 12 },
  { at: new Vector3(10.4, 6.4, -9.4), tint: "#ffd98a", power: 0.9, radius: 8 },
  { at: new Vector3(4, 10.5, -4), tint: "#c9a6ff", power: 0.5, radius: 10 },
  { at: new Vector3(0.4, 9.4, -7.2), tint: "#a8f0dd", power: 0.5, radius: 6 },
  { at: new Vector3(-5.5, 9.2, -7.6), tint: "#fff5dc", power: 0.65, radius: 8 },
  { at: new Vector3(-6, 10.9, -4), tint: "#ffcf3f", power: 0.3, radius: 5 },
  { at: new Vector3(-9.5, 2.9, -3.3), tint: "#ffd98a", power: 0.55, radius: 7 },
  { at: new Vector3(-0.5, 2.9, -3.3), tint: "#c9a6ff", power: 0.4, radius: 6 },
  { at: new Vector3(8.5, 2.9, -3.3), tint: "#ffd98a", power: 0.55, radius: 7 },
  { at: new Vector3(5, -0.8, -3.3), tint: "#7fe283", power: 0.5, radius: 8 },
  { at: new Vector3(-11.2, 6.5, -7), tint: "#ffd98a", power: 0.5, radius: 6 },
];

export const DRIVE_IN = new Matrix4().makeTranslation(0, 0, -25);

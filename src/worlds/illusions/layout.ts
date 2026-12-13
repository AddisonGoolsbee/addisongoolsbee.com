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

export const WING = { y: LEVEL.l0, ceiling: LEVEL.l1 - SLAB, door: 2.15 };
export const MIRROR = { x0: 0.4, x1: 6.4, z0: -14.6, z1: -8.65, glass: { x0: 1.4, x1: 5.4, y0: 0.35, y1: 2.85 } };
export const MIRROR_DOORS = { south: { x0: 1.2, x1: 2.2 }, west: { z0: -12.2, z1: -11.1 }, strip: -6.65, cellar: { x0: 4.3, x1: 5.3 } };
export const HUB = { x0: -1.8, x1: -0.6, z0: -12.3, z1: -5.0, cellar: { z0: -6.2, z1: -5.0 } };
export const CORRIDOR = { x0: -10.05, x1: -1.8, z: -8.2, near: { w: 2.4, h: 3.6 }, far: { w: 0.9, h: 2.0 }, door: { w: 0.7, h: 1.85 } };
export const PASSAGE = { x0: -11.75, x1: -10.25, z0: -12.4, z1: -7.2 };
export const ATRIUM = { x0: -11.85, x1: 0.2, z0: -23.85, z1: -12.4, ceiling: 8 };
export const PERCH = { x0: -11.85, x1: -8.45, z0: -23.85, z1: -18.4, y: 2.4 };
export const PERCH_STAIR = { x0: -11.85, x1: -10.65, z0: -13.4, steps: 17 };
export const TRIBAR = { near: new Vector3(-7.5, PERCH.y, -19.96), heading: new Vector3(0.926, 0, -0.377).normalize(), side: 4.2, k: 0.107 };
export const LANDING = { x0: -2.6, x1: -0.6, z0: -23.0, z1: -20.3 };
export const LOCK = { x0: 6.6, x1: 11.85, z0: -23.85, z1: -14.8, tile: 0.75 };
export const MASK = { x0: 6.6, x1: 11.85, z0: -14.6, z1: -6.65, door: { x0: 9.8, x1: 10.8 }, mouth: { y0: -3.5, y1: -1.6, half: 0.5, back: -7.5 }, lock: { x0: 8.6, x1: 9.8 }, rim: -8.65, depth: 1.3, height: 6.4, width: 4.6 };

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

export const WING_LAMPS = [
  { at: new Vector3(-3.2, -1.0, -8.2), tint: "#ffd98a", power: 0.55, radius: 5 },
  { at: new Vector3(-7.2, -2.0, -8.2), tint: "#ffd98a", power: 0.5, radius: 4 },
  { at: new Vector3(-1.2, -1.0, -6.0), tint: "#a8f0dd", power: 0.4, radius: 4 },
  { at: new Vector3(-11.0, -1.2, -10.0), tint: "#c9a6ff", power: 0.5, radius: 4.5 },
  { at: new Vector3(-5.5, 7.2, -18.0), tint: "#fff5dc", power: 0.6, radius: 15 },
  { at: new Vector3(-10.4, 4.6, -21.6), tint: "#ffcf3f", power: 0.45, radius: 6 },
  { at: new Vector3(-1.4, 0.6, -21.8), tint: "#a8f0dd", power: 0.5, radius: 5 },
  { at: new Vector3(11.3, 2.7, -23.4), tint: "#fff5dc", power: 0.8, radius: 12 },
  { at: new Vector3(9.2, 1.8, -11.6), tint: "#ffd98a", power: 0.6, radius: 9 },
];

export const UPPER = { y: LEVEL.shop, ceiling: 7.2, z1: -12.15, door: { x0: 8.3, x1: 9.3, h: 2.2 } };
export const DRIFT = { x0: 6.6, x1: 11.85, z0: -17.6, z1: UPPER.z1, wall: -17.7, gate: { x0: 8.6, x1: 9.8, h: 2.2 }, disc: { at: new Vector3(11.8, 5.2, -14.9), r: 0.8 }, fovea: (12 * Math.PI) / 180, turns: 1.5, speed: 0.22 };
export const PORTHOLE = { x0: 6.6, x1: 11.85, z0: -23.85, z1: -17.8, face: 6.6, back: 5.6, y: LEVEL.shop + 0.9, slope: (12 * Math.PI) / 180, door: { z0: -19.2, z1: -18.2, h: 2.2 } };
export const HOLES = { real: { z: -22.6, d: 0.31, ring: { r: 0.26, at: 0.56, n: 6 } }, decoy: { z: -20.6, d: 0.27, ring: { r: 0.06, at: 0.25, n: 8 } } };
export const WHITE = { x0: 0.45, x1: 5.6, z0: -23.85, z1: UPPER.z1, door: { z0: -16.65, z1: -15.75, h: 1.9 }, plate: { x: 4.6, z: -22.6, size: 0.9 } };
export const SILL = { x0: -0.9, x1: 0.2, z0: -17.2, z1: -15.2 };

export const GALLERY_LAMPS = [
  { at: new Vector3(9.2, 6.8, -14.9), tint: "#fff5dc", power: 0.7, radius: 7 },
  { at: new Vector3(9.2, 6.8, -20.8), tint: "#ffd98a", power: 0.7, radius: 7 },
  { at: new Vector3(7.0, 4.6, -21.6), tint: "#a8f0dd", power: 0.4, radius: 4 },
];

export const DRIVE_IN = new Matrix4().makeTranslation(0, 0, -25);

import type { Material, Point, Shape } from "./terrain";

export interface Section {
  id: string;
  from: number;
}

export const SECTIONS: Section[] = [
  { id: "knee", from: -1 },
  { id: "shelves", from: 10 },
  { id: "flue", from: 38 },
  { id: "brow", from: 62 },
  { id: "glass", from: 86 },
  { id: "drums", from: 104 },
  { id: "needles", from: 123 },
  { id: "moons", from: 150 },
  { id: "spire", from: 176 },
];

export const sectionAt = (y: number) => {
  let i = 0;
  while (i + 1 < SECTIONS.length && y >= SECTIONS[i + 1].from) i++;
  return i;
};

export const START: Point = [-18, 0];

export interface Camp {
  x0: number;
  x1: number;
  y: number;
  at?: number;
}

export const CAMPS: Camp[] = [
  { x0: -48, x1: 48, y: 0 },
  { x0: -21.5, x1: -14, y: 18.4 },
  { x0: -21, x1: -14, y: 38 },
  { x0: 1.5, x1: 2.5, y: 50.6 },
  { x0: 14, x1: 27, y: 62 },
  { x0: 30, x1: 33, y: 72.6 },
  { x0: 10, x1: 25.5, y: 86 },
  { x0: -12, x1: 12.5, y: 105 },
  { x0: -16, x1: -7, y: 123.2 },
  { x0: -23.8, x1: -22.2, y: 141 },
  { x0: -10, x1: 5, y: 150 },
  { x0: 14.8, x1: 17.2, y: 167.1 },
  { x0: -6, x1: 9.5, y: 177, at: 6 },
  { x0: -3.4, x1: 6, y: 187.8, at: 4.5 },
];

export const campSpot = (c: Camp): Point => [c.at ?? Math.max(c.x0 + 0.6, Math.min(c.x1 - 0.6, (c.x0 + c.x1) / 2)), c.y];
export const campAt = (x: number, y: number) => CAMPS.findIndex((c) => x > c.x0 - 0.7 && x < c.x1 + 0.7 && y > c.y - 1 && y < c.y + 1.5);
export const BELL: Point = [0, 202];
export const BELL_RADIUS = 1.6;

const R = (x0: number, y0: number, x1: number, y1: number, mat: Material = "rock"): Shape => ({
  points: [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ],
  mat,
});
const P = (points: Point[], mat: Material = "rock"): Shape => ({ points, mat });
const C = (cx: number, cy: number, r: number, n = 9, spin = 0, mat: Material = "rock"): Shape => ({
  points: Array.from({ length: n }, (_, i) => {
    const a = spin + (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Point;
  }),
  mat,
});
const pane = (cx: number, cy: number, w: number, tilt: number, mat: Material = "ice"): Shape => {
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const h = 0.7;
  const at = (u: number, v: number): Point => [cx + u * c - v * s, cy + u * s + v * c];
  return P([at(-w / 2, -h), at(w / 2, -h), at(w / 2, 0), at(-w / 2, 0)], mat);
};

const floor = P([
  [-48, -8],
  [48, -8],
  [48, 0],
  [-48, 0],
]);
const rims = [
  P([
    [-60, -8],
    [-48, -8],
    [-48, 26],
    [-52, 34],
    [-60, 40],
  ]),
  P([
    [48, -8],
    [60, -8],
    [60, 40],
    [52, 34],
    [48, 26],
  ]),
];

const knee = [
  P([
    [-21, 0],
    [-21, 0.6],
    [-24.5, 0.6],
    [-24.5, 1.5],
    [-28, 1.5],
    [-31, 2.6],
    [-33.5, 2.6],
    [-33.5, 5.4],
    [-37.5, 5.4],
    [-38.5, 0],
  ]),
  R(-48, 8.4, -40.5, 9.2),
];

const shelves = [
  R(-36, 11.8, -32, 12.6),
  R(-29, 15, -25, 15.8),
  R(-21.5, 17.6, -14, 18.4),
  R(-28, 21, -24.5, 21.8),
  R(-35, 24.2, -31.5, 25),
  R(-42, 27.2, -38.5, 28),
  R(-34.5, 30.6, -31.5, 31.4),
  R(-27, 33.8, -24.5, 34.6),
  R(-21, 37.2, -14, 38),
];

const core = [
  P([
    [-14, 3.4],
    [-8, 5.6],
    [0, 6.5],
    [8, 5.6],
    [14, 3.4],
    [14, 30],
    [22, 30],
    [22, 30.8],
    [-2.5, 30.8],
    [-2.5, 38],
    [-14, 38],
  ]),
  P([
    [-14, 41.2],
    [-2.5, 41.2],
    [-2.5, 62],
    [-14, 62],
  ]),
  P([
    [2.5, 34],
    [14, 34],
    [14, 62],
    [2.5, 62],
  ]),
];

const flue = [R(1.3, 36.6, 2.5, 37.2), R(-2.5, 44.6, -1.4, 45.2), R(1.5, 50, 2.5, 50.6), R(-2.5, 55.4, -1.6, 56), R(1.6, 59.4, 2.5, 60)];

const brow = [
  R(14, 61.2, 27, 62),
  R(29.5, 65, 32.5, 65.8),
  R(24.5, 68.4, 27.5, 69.2),
  R(30, 71.8, 33, 72.6),
  R(25.5, 75.2, 28.5, 76),
  R(31, 79.2, 34, 80),
  R(28, 82.8, 30.5, 83.6),
  P([
    [-12, 65.5],
    [11, 65.5],
    [11, 79.5],
    [24, 80.5],
    [26, 83],
    [25.5, 86],
    [-12, 86],
  ]),
];

const glass = [
  pane(18, 89.2, 3.2, 0.42),
  pane(13, 92.4, 3.2, -0.42),
  pane(18, 95.6, 3.2, 0.42),
  pane(13, 98.8, 3.2, -0.42),
  pane(18, 102, 3.2, 0.42),
  P(
    [
      [-10, 86],
      [7, 86],
      [7, 104.2],
      [-10, 104.2],
    ],
    "ice",
  ),
  R(-24, 85.2, -12, 86),
];

const drums = [
  R(-12, 104.2, 12.5, 105),
  R(-1, 105, 2, 105.6, "drum"),
  R(2.5, 108.4, 5.5, 109, "drum"),
  R(-1, 111.2, 2, 111.8, "drum"),
  R(-4.5, 114, -1.5, 114.6, "drum"),
  R(-8, 116.8, -5, 117.4, "drum"),
  R(-4.5, 119.6, -1.5, 120.2, "drum"),
  R(-16, 122.4, -7, 123.2),
  P([
    [-12, 105],
    [-10, 105],
    [-10, 122.4],
    [-12, 122.4],
  ]),
  P([
    [7, 108.4],
    [9, 108.4],
    [9, 131],
    [7, 131],
  ]),
  P([
    [-12, 126.6],
    [7, 126.6],
    [7, 131],
    [-12, 131],
  ]),
];

const needles = [
  P([
    [-12, 105],
    [-12, 122.4],
    [-16, 122.4],
    [-17, 105],
  ]),
  P([
    [-20.4, 118],
    [-19.8, 126],
    [-19, 126],
    [-18.4, 118],
  ]),
  P([
    [-24.4, 120],
    [-23.8, 129],
    [-23, 129],
    [-22.4, 120],
  ]),
  P([
    [-28.4, 124],
    [-27.8, 132],
    [-27, 132],
    [-26.4, 124],
  ]),
  P([
    [-32.4, 127],
    [-31.8, 135],
    [-31, 135],
    [-30.4, 127],
  ]),
  P([
    [-28, 131],
    [-27.4, 138],
    [-26.6, 138],
    [-26, 131],
  ]),
  P([
    [-24, 134],
    [-23.4, 141],
    [-22.6, 141],
    [-22, 134],
  ]),
  P([
    [-20, 137],
    [-19.4, 144],
    [-18.6, 144],
    [-18, 137],
  ]),
  P([
    [-16, 140],
    [-15.4, 147],
    [-14.6, 147],
    [-14, 140],
  ]),
  P([
    [-12, 131],
    [7, 131],
    [5, 150],
    [-10, 150],
  ]),
];

const moons = [
  C(9.5, 153.5, 1.6, 9, 0.2),
  C(15, 157, 1.5, 9, 0.4),
  C(10.5, 161.5, 1.4, 8, 0.1),
  C(16, 165.5, 1.6, 9, 0.5),
  C(12, 170, 1.4, 8, 0.3),
  C(15.5, 173.5, 1.5, 9, 0.2),
];

const LEVEL = 3.6;
const BASE = 177;
const HOLE = 2.6;
const slab = (k: number) => {
  const y = BASE + k * LEVEL;
  if (k === 0) return [R(-6, y - 0.6, 9.5, y)];
  if (k === 6) return [R(-6.6, y - 0.6, -HOLE / 2, y), R(HOLE / 2, y - 0.6, 6.6, y)];
  return k % 2 ? [R(-6 + HOLE, y - 0.6, 6, y)] : [R(-6, y - 0.6, 6 - HOLE, y)];
};

const spire = [
  P([
    [-6, BASE - 0.6],
    [6, BASE - 0.6],
    [0, BASE - 4],
  ]),
  R(-6.6, BASE - 0.6, -6, BASE + 6 * LEVEL),
  R(6, BASE + 3, 6.6, BASE + 6 * LEVEL),
  ...Array.from({ length: 7 }, (_, k) => slab(k)).flat(),
  R(1, BASE, 2.2, BASE + 0.5),
  R(-3.4, BASE, -2.6, BASE + 0.4),
  R(-1, BASE + LEVEL, 0.2, BASE + LEVEL + 0.6),
  R(-2.6, BASE + 2 * LEVEL + 2.2, -1.4, BASE + 3 * LEVEL - 0.6),
  R(0.6, BASE + 3 * LEVEL, 1.6, BASE + 3 * LEVEL + 0.5),
  R(-1.2, BASE + 4 * LEVEL + 2.3, 0.4, BASE + 5 * LEVEL - 0.6),
  R(2.6, BASE + 5 * LEVEL, 3.4, BASE + 5 * LEVEL + 0.6),
];

const perches = [
  R(-47, 30.6, -43.5, 31.2),
  R(37, 73.4, 38.6, 74),
  R(7, 100.6, 8.6, 101.2),
  R(1.5, 121.8, 3.5, 122.4),
  P([
    [-36.8, 127],
    [-36.2, 138.5],
    [-35.6, 138.5],
    [-35, 127],
  ]),
  C(23, 166, 1.2, 8, 0.2),
];

export const SPARKS: Point[] = [
  [-45, 31.9],
  [37.8, 74.7],
  [7.8, 101.9],
  [2.5, 123.1],
  [-35.9, 139.2],
  [23, 167.9],
];

export const SHAPES: Shape[] = [floor, ...rims, ...knee, ...shelves, ...core, ...flue, ...brow, ...glass, ...drums, ...needles, ...moons, ...spire, ...perches];

export const BACKDROP: Point[] = [
  [-16, 3],
  [-16, 40],
  [-15, 64],
  [-13, 86],
  [-12, 104],
  [-13, 128],
  [-11, 150],
  [7, 150],
  [9, 128],
  [9, 105],
  [8, 86],
  [13, 64],
  [15, 40],
  [16, 3],
];

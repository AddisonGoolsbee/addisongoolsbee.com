export type Pt = readonly [number, number];
export type Shape = readonly Pt[];
export type Side = 1 | -1;

export const MID_X = 131;
export const WRIST_Y = 132;
export const SIZE = 1.25;
const BEND = 18;
export const TILT = 9;
export const GAP = -0.36;
const SWING = 13.9;
const WHIP = 1.2;
export const HIT = [0.1, 0.35, 0.6, 0.85];
export const WRIST: Pt = [9, 2];
const ELBOW: Pt = [98, 77];
const KNUCKLE: Pt = [6, -42];

const rad = (deg: number) => (deg * Math.PI) / 180;

const turn = (p: Pt, deg: number, about: Pt): Pt => {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  const dx = p[0] - about[0];
  const dy = p[1] - about[1];
  return [about[0] + dx * c - dy * s, about[1] + dx * s + dy * c];
};

const lerp = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

export type Tone = 0 | 1 | 2 | 3;
export type Piece = { fill: Shape; lines: Shape[]; facets: [Shape, Tone][] };

const digit = (length: number, base: number, tip: number, x: number, y: number, tilt: number): Piece => {
  const c = tip * 0.38;
  const B: Pt = [0, 0];
  const C: Pt = [-0.6, -length * 0.5];
  const D: Pt = [0, -(length - c)];
  const E: Pt = [c, -length];
  const F: Pt = [tip - c, -length];
  const G: Pt = [tip, -(length - c)];
  const H: Pt = [base - (base - tip) * 0.6, -length * 0.5];
  const I: Pt = [base, 0];
  const out = (shape: Shape) => shape.map((p) => turn([p[0] + x, p[1] + y], tilt, [x, y])).map((p) => turn(p, -BEND, KNUCKLE));
  const fill = out([[0.6, 4], B, C, D, E, F, G, H, I, [base - 0.6, 4]]);
  const b1 = lerp(B, I, 0.48);
  const c1 = lerp(C, H, 0.48);
  const d1 = lerp(D, G, 0.48);
  return {
    fill,
    lines: [fill.slice(1, -1)],
    facets: [
      [out([B, C, D, d1, c1, b1]), 0],
      [out([b1, c1, d1, G, H, I]), 2],
      [out([D, E, F, G]), 1],
    ],
  };
};

const FINGER_SET = [
  { length: 30, base: 9, tip: 7.8, x: 9, tilt: 6 },
  { length: 37.5, base: 9.6, tip: 8.4, x: 6.1, tilt: 3.5 },
  { length: 41.5, base: 10.2, tip: 8.9, x: 3.1, tilt: 1.5 },
  { length: 38.5, base: 11, tip: 9.4, x: 0.2, tilt: 0 },
];
export const FINGERS: Piece[] = FINGER_SET.map((f) => digit(f.length, f.base, f.tip, f.x, -40.5, f.tilt));

export const ARM: Piece = {
  fill: [[0.5, 4], [17.5, 2], [100, 66], [92, 86]],
  lines: [[[0.5, 4], [92, 86]], [[17.5, 2], [100, 66]]],
  facets: [[[[0.5, 4], [9, 3], [96, 76], [92, 86]], 1], [[[9, 3], [17.5, 2], [100, 66], [96, 76]], 2]],
};

const PALM_FILL: Shape = [[0.5, 4], [-1.2, -11], [-1, -26], [0.6, -41.5], [6, -44], [10, -47], [14.5, -46.5], [17.8, -43], [19, -30], [18.4, -10], [17.5, 2]];
export const PALM: Piece = {
  fill: PALM_FILL,
  lines: [PALM_FILL.slice(0, 4), PALM_FILL.slice(7)],
  facets: [
    [[[-1, -26], [0.6, -41.5], [6, -44], [10, -47], [11, -28]], 0],
    [[[11, -28], [10, -47], [14.5, -46.5], [17.8, -43], [19, -30]], 3],
    [[[11, -28], [19, -30], [18.4, -10], [17.5, 2], [11, 2]], 2],
  ],
};

const THUMB_FILL: Shape = [[1.4, 3], [0, -15], [0.6, -27], [3, -33], [7.5, -33.5], [10.4, -28], [11.4, -18], [13.2, -6], [15, 2.5]];
export const THUMB: Piece = {
  fill: THUMB_FILL,
  lines: [THUMB_FILL.slice(2, 8)],
  facets: [
    [[[1.4, 3], [0, -15], [0.6, -27], [3, -33], [6.5, -27], [7, 3]], 0],
    [[[6.5, -27], [3, -33], [7.5, -33.5], [10.4, -28]], 1],
    [[[7, 3], [6.5, -27], [10.4, -28], [11.4, -18], [13.2, -6], [15, 2.5]], 2],
  ],
};

const PARTS = { palm: PALM.fill, arm: ARM.fill, pinky: FINGERS[0].fill, ring: FINGERS[1].fill, middle: FINGERS[2].fill, index: FINGERS[3].fill, thumb: THUMB.fill };
type Part = keyof typeof PARTS;

export const angles = (t: number) => {
  const swing = SWING * Math.sin(2 * Math.PI * (t - HIT[0]));
  const whip = WHIP * Math.sin(4 * Math.PI * (t - HIT[0])) ** 2;
  return { left: swing - whip, right: swing + whip };
};

export const elbow = (side: Side): Pt => {
  const e = turn(ELBOW, TILT, WRIST);
  return [MID_X + side * (GAP + e[0] * SIZE), WRIST_Y + e[1] * SIZE];
};

const place = (side: Side, deg: number) => (p: Pt): Pt => {
  const q = turn(p, TILT, WRIST);
  return turn([MID_X + side * (GAP + q[0] * SIZE), WRIST_Y + q[1] * SIZE], deg, elbow(side));
};

const cross = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const edges = (s: Shape) => s.map((p, i) => [p, s[(i + 1) % s.length]] as const);
const nearest = (p: Pt, a: Pt, b: Pt): Pt => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = dx * dx + dy * dy;
  const k = l === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
  return [a[0] + k * dx, a[1] + k * dy];
};

const gapBetween = (A: Shape, B: Shape) => {
  let best = { d: Infinity, at: A[0] as Pt };
  for (const [a, b] of edges(A))
    for (const [c, e] of edges(B)) {
      if (cross(a, b, c) * cross(a, b, e) < 0 && cross(c, e, a) * cross(c, e, b) < 0) return { d: -1, at: a };
      for (const [p, s, u] of [[a, c, e], [b, c, e], [c, a, b], [e, a, b]] as const) {
        const q = nearest(p, s, u);
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < best.d) best = { d, at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] };
      }
    }
  return best;
};

export const touch = (t: number) => {
  const { left, right } = angles(t);
  const L = place(-1, left);
  const R = place(1, right);
  let best = { d: Infinity, at: [0, 0] as Pt, left: "arm" as Part, right: "arm" as Part };
  for (const [l, a] of Object.entries(PARTS) as [Part, Shape][])
    for (const [r, b] of Object.entries(PARTS) as [Part, Shape][]) {
      const g = gapBetween(a.map(L), b.map(R));
      if (g.d < best.d) best = { ...g, left: l, right: r };
    }
  return best;
};

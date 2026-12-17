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

const arc = (cx: number, cy: number, r: number, from: number, to: number, steps: number): Pt[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = rad(from + ((to - from) * i) / steps);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt;
  });

const digit = (length: number, base: number, tip: number, x: number, y: number, tilt: number, root = 0): Shape => {
  const r = tip / 2;
  const top = -(length - r);
  const pts: Pt[] = [[0.6, root], [0, 0], [-0.7, top * 0.5], ...arc(r, top, r, 180, 360, 10), [base - (base - tip) * 0.6, top * 0.5], [base, 0], [base - 0.6, root]];
  return pts.map((p) => turn([p[0] + x, p[1] + y], tilt, [x, y]));
};

const nail = (length: number, tip: number, x: number, y: number, tilt: number): Shape => {
  const r = tip / 2;
  const top = -(length - r);
  const pts: Pt[] = [[tip - 0.5, top + 6.5], ...arc(r, top, r - 0.8, 335, 360, 2), [tip - 2.9, top + 0.5], [tip - 3.1, top + 6]];
  return pts.map((p) => turn([p[0] + x, p[1] + y], tilt, [x, y]));
};

const bent = (shape: Shape): Shape => shape.map((p) => turn(p, -BEND, KNUCKLE));

export type Piece = { fill: Shape; lines: Shape[] };

export const ARM: Piece = { fill: [[0.5, 4], [17.5, 2], [100, 66], [92, 86]], lines: [[[0.5, 4], [92, 86]], [[17.5, 2], [100, 66]]] };
const PALM_FILL: Shape = [
  [0.5, 4], [-0.6, -3], [-1.2, -11], [-1, -24], [-0.3, -35], [0.6, -41.5],
  [6, -44], [10, -47], [14.5, -46.5], [17.8, -43], [19, -36], [19, -22], [18.4, -10], [17.5, 2],
];
export const PALM: Piece = { fill: PALM_FILL, lines: [PALM_FILL.slice(0, 6), PALM_FILL.slice(9)] };
export const PALM_LIT: Shape = [[2, 2], [1, -11], [1.2, -24], [2, -37], [6, -40], [7, -26], [6.5, -8]];
export const PALM_SHADE: Shape = [[17.8, -43], [19, -36], [19, -22], [18.4, -10], [17.5, 2], [15, 1.5], [16, -12], [16.4, -26], [15.6, -40]];

const FINGER_SET = [
  { length: 30, base: 9, tip: 7.8, x: 9, tilt: 6 },
  { length: 37.5, base: 9.6, tip: 8.4, x: 6.1, tilt: 3.5 },
  { length: 41.5, base: 10.2, tip: 8.9, x: 3.1, tilt: 1.5 },
  { length: 38.5, base: 11, tip: 9.4, x: 0.2, tilt: 0 },
];
const FINGER_FILL: Shape[] = FINGER_SET.map((f) => bent(digit(f.length, f.base, f.tip, f.x, -40.5, f.tilt, 4)));
export const FINGERS: Piece[] = FINGER_FILL.map((fill) => ({ fill, lines: [fill.slice(1, -1)] }));
export const FINGER_LIT: Shape[] = FINGER_SET.map((f) => bent(digit(f.length - 3.5, f.base * 0.3, f.tip * 0.32, f.x + 1.4, -42.5, f.tilt)));
export const FINGER_SHADE: Shape[] = FINGER_SET.map((f) => bent(digit(f.length - 2, f.base * 0.28, f.tip * 0.3, f.x + f.base * 0.66, -42.5, f.tilt)));
export const NAILS: Shape[] = FINGER_SET.map((f) => bent(nail(f.length, f.tip, f.x, -40.5, f.tilt)));

const THUMB_FILL: Shape = [
  [1.4, 3], [0.4, -6], [0, -15], [0.4, -24], ...arc(5.4, -28.5, 4.8, 180, 345, 8), [10.6, -22], [11.2, -13], [12.6, -5], [14.8, 2.5],
];
export const THUMB: Piece = { fill: THUMB_FILL, lines: [THUMB_FILL.slice(5, -2)] };
export const THUMB_LIT: Shape = [[2.2, 0], [1.4, -12], [1.8, -24], [3.6, -29.5], [5, -24], [4.6, -10]];
export const THUMB_NAIL: Shape = [[9.7, -24.5], ...arc(5.4, -28.5, 4.0, 300, 345, 3), [7.7, -27.5], [7.9, -24]];

const PARTS = { palm: PALM.fill, arm: ARM.fill, pinky: FINGER_FILL[0], ring: FINGER_FILL[1], middle: FINGER_FILL[2], index: FINGER_FILL[3], thumb: THUMB.fill };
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

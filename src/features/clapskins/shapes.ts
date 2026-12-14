import { ramps as hexRamps, rgb, type PaletteName } from "../../palette";

export type Tone = 0 | 1 | 2;
export type Pt = [number, number];
export type Tri = [number, number, number, number, number, number, Tone];
export type RGB = [number, number, number];
export type Ramp = [RGB, RGB, RGB];

const LIGHT: Pt = [-Math.SQRT1_2, -Math.SQRT1_2];

const toneAt = (x: number, y: number): Tone => {
  const len = Math.hypot(x, y);
  if (len < 1e-6) return 1;
  const d = (x * LIGHT[0] + y * LIGHT[1]) / len;
  return d > 0.35 ? 0 : d < -0.35 ? 2 : 1;
};

const tri = (a: Pt, b: Pt, c: Pt, tone: Tone | "auto", about: Pt = [0, 0]): Tri => {
  const t = tone === "auto" ? toneAt((a[0] + b[0] + c[0]) / 3 - about[0], (a[1] + b[1] + c[1]) / 3 - about[1]) : tone;
  return [a[0], a[1], b[0], b[1], c[0], c[1], t];
};

export function fan(pts: Pt[], tone: Tone | "auto" = "auto"): Tri[] {
  const c: Pt = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  return pts.map((p, i) => tri(c, p, pts[(i + 1) % pts.length], tone, c));
}

export function oval(cx: number, cy: number, rx: number, ry: number, turn = 0, n = 6): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    return [cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)] as Pt;
  });
}

export function star(n: number, outer: number, inner: number, turn = -Math.PI / 2): Tri[] {
  const out: Tri[] = [];
  for (let k = 0; k < n; k++) {
    const a = turn + (k / n) * Math.PI * 2;
    const tip: Pt = [Math.cos(a) * outer, Math.sin(a) * outer];
    const before: Pt = [Math.cos(a - Math.PI / n) * inner, Math.sin(a - Math.PI / n) * inner];
    const after: Pt = [Math.cos(a + Math.PI / n) * inner, Math.sin(a + Math.PI / n) * inner];
    out.push(tri([0, 0], before, tip, "auto"), tri([0, 0], tip, after, "auto"));
  }
  return out;
}

export function ring(n: number, outer: number, inner: number): Tri[] {
  const out: Tri[] = [];
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2;
    const a1 = ((k + 1) / n) * Math.PI * 2;
    const p = (a: number, r: number): Pt => [Math.cos(a) * r, Math.sin(a) * r];
    const tone = toneAt(Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2));
    out.push(tri(p(a0, inner), p(a0, outer), p(a1, outer), tone), tri(p(a0, inner), p(a1, outer), p(a1, inner), tone));
  }
  return out;
}

const quad = (a: Pt, b: Pt, c: Pt, d: Pt, tone: Tone | "auto"): Tri[] => [tri(a, b, c, tone, centre([a, b, c, d])), tri(a, c, d, tone, centre([a, b, c, d]))];
const centre = (pts: Pt[]): Pt => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

const dashes = (n: number, from: number, to: number, w: number, turn = 0): Tri[] =>
  Array.from({ length: n }, (_, k) => {
    const a = turn + (k / n) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const at = (r: number, side: number): Pt => [c * r - s * side, s * r + c * side];
    return quad(at(from, -w), at(to, -w), at(to, w), at(from, w), 0);
  }).flat();

export const SHAPES = {
  spark: [tri([1, 0], [0.15, -0.3], [0, 0], 0), tri([1, 0], [0, 0], [0.15, 0.3], 1), tri([0.15, -0.3], [-2.2, 0], [0, 0], 1), tri([0, 0], [-2.2, 0], [0.15, 0.3], 2)],
  petal: [
    tri([0, 0], [1, 0], [0.45, -0.5], 0),
    tri([0, 0], [0.45, -0.5], [-0.45, -0.42], 0),
    tri([0, 0], [-0.45, -0.42], [-1, 0], 1),
    tri([0, 0], [0.45, 0.5], [1, 0], 1),
    tri([0, 0], [-0.45, 0.42], [0.45, 0.5], 1),
    tri([0, 0], [-1, 0], [-0.45, 0.42], 2),
  ],
  bloom: [
    tri([0, 0], [0.85, 0], [1, -0.32], 0),
    tri([0, 0], [1, -0.32], [0.35, -0.42], 0),
    tri([0, 0], [0.35, -0.42], [-1, 0], 1),
    tri([0, 0], [1, 0.32], [0.85, 0], 1),
    tri([0, 0], [0.35, 0.42], [1, 0.32], 1),
    tri([0, 0], [-1, 0], [0.35, 0.42], 2),
  ],
  star: star(5, 1, 0.45),
  bubble: [...ring(10, 1, 0.84), ...fan([[-0.58, -0.28], [-0.42, -0.55], [-0.3, -0.48], [-0.46, -0.22]], 0)],
  pop: dashes(6, 0.75, 1.35, 0.09, 0.3),
  sliver: [tri([-1.2, 0], [1.2, -0.12], [0.1, 0], 0), tri([-1.2, 0], [0.1, 0], [0.2, 0.26], 2), tri([0.1, 0], [1.2, -0.12], [0.2, 0.26], 1)],
  wedge: [tri([-0.9, -0.5], [1, -0.1], [0.05, 0.1], 0), tri([-0.9, -0.5], [0.05, 0.1], [-0.3, 0.6], 1), tri([0.05, 0.1], [1, -0.1], [-0.3, 0.6], 2)],
  pane: fan([[-0.7, -0.6], [0.6, -0.7], [0.9, 0.3], [-0.4, 0.6]]),
  quaver: [...fan(oval(-0.28, 0.62, 0.4, 0.28, -0.4)), ...quad([0.02, -1.15], [0.16, -1.15], [0.16, 0.6], [0.02, 0.6], 1), tri([0.16, -1.15], [0.7, -0.55], [0.16, -0.75], 2), tri([0.16, -0.75], [0.7, -0.55], [0.55, -0.2], 1)],
  pair: [
    ...fan(oval(-0.7, 0.62, 0.36, 0.26, -0.4)),
    ...fan(oval(0.62, 0.45, 0.36, 0.26, -0.4)),
    ...quad([-0.46, -0.95], [-0.34, -0.95], [-0.34, 0.6], [-0.46, 0.6], 1),
    ...quad([0.86, -1.1], [0.98, -1.1], [0.98, 0.42], [0.86, 0.42], 1),
    ...quad([-0.46, -0.95], [0.98, -1.1], [0.98, -0.82], [-0.46, -0.67], 2),
  ],
  confetti: [...quad([-1.1, -0.7], [-0.35, -0.95], [-0.2, -0.25], [-0.95, -0.05], 0), ...fan([[0.2, -1], [1.05, -0.55], [0.35, -0.15]], 1), ...quad([-0.45, 0.25], [0.45, 0.2], [0.6, 0.95], [-0.3, 1], 2)],
  palms: [
    ...fan([[-0.9, 1.1], [-1.05, 0.1], [-0.7, -0.75], [-0.2, -0.95], [0, -0.55], [-0.15, 0.95]]),
    ...fan([[0.9, 1.1], [0.15, 0.95], [0, -0.55], [0.2, -0.95], [0.7, -0.75], [1.05, 0.1]]),
  ],
  burst: dashes(3, 1.05, 1.45, 0.1, -Math.PI / 2 - 0.55).concat(dashes(1, 1.05, 1.5, 0.1, -Math.PI / 2)),
  bowl: [...quad([-1.25, -0.45], [1.25, -0.45], [1.02, 0.15], [-1.02, 0.15], 0), ...quad([-1.02, 0.15], [1.02, 0.15], [0.8, 0.75], [-0.8, 0.75], 2)],
  pennant: [tri([-0.9, -0.45], [-0.9, -1.2], [-0.4, -1.0], 0), tri([0.6, -0.45], [0.6, -1.25], [1.1, -1.05], 1)],
  sparkle: [...star(4, 1.2, 0.3), ...fan(oval(0.95, 0.85, 0.22, 0.22, 0, 5), 0)],
  block: [...quad([-1.1, -0.45], [0.1, -0.95], [1.1, -0.55], [-0.1, -0.05], 0), ...quad([-1.1, -0.45], [-0.1, -0.05], [-0.1, 0.95], [-1.1, 0.45], 1), ...quad([-0.1, -0.05], [1.1, -0.55], [1.1, 0.45], [-0.1, 0.95], 2)],
  slot: quad([-0.85, 0.05], [-0.35, 0.25], [-0.35, 0.4], [-0.85, 0.2], 2),
  bell: [...fan([[-0.25, -1.05], [0.25, -1.05], [0.55, -0.5], [0.65, 0.25], [1.05, 0.7], [-1.05, 0.7], [-0.65, 0.25], [-0.55, -0.5]]), ...fan(oval(0, 0.95, 0.28, 0.22, 0, 5), 2)],
  heads: [...fan(oval(-0.7, -0.35, 0.36, 0.36)), ...fan(oval(0.7, -0.35, 0.36, 0.36)), ...fan(oval(0, -0.55, 0.42, 0.42))],
  shoulders: [...quad([-1.3, 1.05], [-1.1, 0.2], [-0.3, 0.2], [-0.1, 1.05], 1), ...quad([0.1, 1.05], [0.3, 0.2], [1.1, 0.2], [1.3, 1.05], 2), ...quad([-0.75, 1.1], [-0.55, 0.05], [0.55, 0.05], [0.75, 1.1], 0)],
} satisfies Record<string, Tri[]>;

export type ShapeId = keyof typeof SHAPES;
export const SHAPE_IDS = Object.keys(SHAPES) as ShapeId[];

export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const of = (...names: [PaletteName, PaletteName, PaletteName]): Ramp => names.map(rgb) as Ramp;
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;

export const RAMPS = {
  gold: of("cream", "gold", "gold-lo"),
  ember: of("cream", "gold-hi", "gold"),
  pink: [mix(rgb("berry"), rgb("cream"), 0.62), mix(rgb("berry"), rgb("cream"), 0.32), rgb("berry")] as Ramp,
  blush: [rgb("cream"), mix(rgb("berry"), rgb("cream"), 0.7), mix(rgb("berry"), rgb("cream"), 0.45)] as Ramp,
  ivory: of("cream", "moon", "paper-dim"),
  crystal: [rgb("cream"), rgb("crystal"), mix(rgb("crystal"), rgb("portal"), 0.45)] as Ramp,
  sea: of("moonlit-hi", "seafoam", "lagoon"),
  glass: [rgb("moonlit-hi"), mix(rgb("crystal"), rgb("moonlit-hi"), 0.45), rgb("lagoon-deep")] as Ramp,
  teal: of("seafoam", "lagoon", "lagoon-deep"),
  plum: [mix(rgb("portal"), rgb("cream"), 0.5), rgb("portal"), rgb("plum")] as Ramp,
  wood: [hex(hexRamps.leather[0]), hex(hexRamps.leather[2]), hex(hexRamps.leather[4])] as Ramp,
  berry: [mix(rgb("berry"), rgb("cream"), 0.4), rgb("berry"), mix(rgb("berry"), rgb("plum-deep"), 0.4)] as Ramp,
  confetti: of("gold", "crystal", "berry"),
  ink: of("muted", "ink", "ink"),
} satisfies Record<string, Ramp>;

export type RampId = keyof typeof RAMPS;
export const RAMP_IDS = Object.keys(RAMPS) as RampId[];

import { palette } from "../../../../palette";

export type RGB = [number, number, number];

export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = (c: RGB, k = 1, alpha = 1) =>
  `rgba(${Math.min(255, Math.round(c[0] * k))},${Math.min(255, Math.round(c[1] * k))},${Math.min(255, Math.round(c[2] * k))},${alpha})`;
export const hash = (i: number, j: number, k = 0) => {
  const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

const P = Object.fromEntries(Object.entries(palette).map(([k, v]) => [k, hex(v)])) as Record<keyof typeof palette, RGB>;
export const C = P;

export const ROCK: RGB[] = [
  P.dusk,
  mix(P.dusk, P["lagoon-deep"], 0.32),
  mix(P.ink, P.dusk, 0.55),
  mix(P.dusk, P["plum-deep"], 0.5),
  mix(P.dusk, P.crystal, 0.18),
  mix(P["plum-deep"], P.berry, 0.22),
  mix(P.dusk, P["gold-deep"], 0.28),
  mix(P.muted, P.moon, 0.32),
  mix(P["plum-deep"], P.portal, 0.4),
];

export const RIM: RGB[] = [P.seafoam, P.seafoam, P.lagoon, P.portal, P.crystal, P.berry, P.gold, P.moon, P.portal];

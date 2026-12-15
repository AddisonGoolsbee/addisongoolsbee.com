import { palette, ramps, type PaletteName } from "../../palette";

export const PLANT_AT = 25;
const POWER = 0.434;
const FIRST = 60;
const BUD = 14;
const GAP = 15;
const WIDEN = 0.0055;

export const FLOWER_AT = 5_000_000;
const NEST_FROM = 3500;

export const heightAt = (n: number) => (n < PLANT_AT ? 0 : 900 * (n / 10_000) ** POWER);
const countFor = (h: number) => 10_000 * (h / 900) ** (1 / POWER);

export const spacing = (y: number) => GAP + WIDEN * y;
export const leafY = (k: number) => (FIRST + GAP / WIDEN) * (1 + WIDEN) ** (k - 1) - GAP / WIDEN;
export const leafAt = (k: number) => Math.ceil(countFor(leafY(k) + BUD));

export function leavesAt(n: number) {
  const h = heightAt(n) - BUD;
  if (h < FIRST) return 0;
  let k = Math.max(1, 1 + Math.floor(Math.log((h + GAP / WIDEN) / (FIRST + GAP / WIDEN)) / Math.log(1 + WIDEN)));
  while (leafAt(k + 1) <= n) k++;
  while (k > 0 && leafAt(k) > n) k--;
  return k;
}

export const maturity = (k: number, h: number) => {
  const x = Math.min(1, Math.max(0, (h - leafY(k) - BUD) / (2 * spacing(leafY(k)))));
  return 0.6 + 0.4 * x * x * (3 - 2 * x);
};

export const radius = (y: number, h: number) => Math.min(2.2 + 0.009 * Math.max(0, h - y) ** 0.78, 9 + 0.025 * Math.max(0, y));

const LEAN = Math.sin(0.6) + 0.4 * Math.sin(2);

export interface Route {
  from: number;
  full: number;
  back: number;
  end: number;
  x: number;
  squeeze: number;
  shift?: boolean;
  lean?: number;
}

let route: Route | null = null;
export const setStemRoute = (r: Route | null) => void (route = r);

const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

export const LEAN_RISE = 80;
export const leanAt = (y: number, r: Route | Omit<Route, "x"> | null) => (r?.lean ? r.lean * ease(y / LEAN_RISE) : 0);

export const onRoute = (y: number, r: Route) => (y < r.full ? ease((y - r.from) / (r.full - r.from)) : y > r.back ? 1 - ease((y - r.back) / (r.end - r.back)) : 1);

export function leafYaw(yaw: number, y: number, r: Route | null = route) {
  if (!r) return yaw;
  const k = 1 - (1 - r.squeeze) * onRoute(y, r);
  const x = Math.cos(yaw) * k;
  return Math.atan2((Math.sin(yaw) < 0 ? -1 : 1) * Math.sqrt(1 - x * x), x);
}

export function stemAt(y: number, r: Route | null = route): [number, number, number] {
  const sway = 4 + 24 * (1 - Math.exp(-y / 2500));
  const x = -60 * (1 - Math.exp(-y / 1500)) + sway * (Math.sin(y / 170 + 0.6) + 0.4 * Math.sin(y / 61 + 2)) - sway * LEAN + leanAt(y, r);
  return [
    r ? x + (r.shift ? r.x : r.x - x) * onRoute(y, r) : x,
    y,
    sway * 0.7 * Math.cos(y / 230 + 1) - sway * 0.7 * Math.cos(1),
  ];
}

export const KINDS = ["drop", "lance", "tooth", "ivy", "fern", "fan", "split"] as const;
export type Kind = (typeof KINDS)[number];
const FROM: Record<Kind, number> = { drop: 0, lance: 200, tooth: 420, ivy: 750, fern: 1300, fan: 2300, split: 3800 };

export function rand(seed: number) {
  let t = (seed * 0x9e3779b1 + 0x6d2b79f5) | 0;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export const SPECIALS = ["dew", "paper", "sleepy"] as const;
export type Special = (typeof SPECIALS)[number];

export interface Leaf {
  k: number;
  y: number;
  kind: Kind;
  tone: string;
  vein: string;
  variegated: boolean;
  length: number;
  width: number;
  yaw: number;
  rise: number;
  droop: number;
  fold: number;
  parts: number;
  branch: number;
  twin: boolean;
  bird: PaletteName | null;
  special: Special | null;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const BIRDS: PaletteName[] = ["berry", "crystal", "plum", "gold", "seafoam", "portal"];
const GREENS = ramps.leaf;
const WIDTH: Record<Kind, number> = { drop: 0.55, lance: 0.32, tooth: 0.45, ivy: 0.9, fern: 0.55, fan: 0.9, split: 0.9 };

export function leaf(k: number): Leaf {
  const r = rand(k);
  const y = leafY(k);
  const open = KINDS.filter((kind) => FROM[kind] <= y && (kind !== "drop" || y < FROM.fern));
  const newest = open[open.length - 1];
  const kind = open.length === 1 || r() < 0.5 ? newest : open[Math.floor(r() * open.length)];
  const gold = y > 3000 && k % 23 === 0;
  const [lo, hi] = y < 300 ? [2, 4] : y < 900 ? [1, 5] : [0, GREENS.length - 1];
  const shade = lo + Math.floor(r() * (hi - lo + 1));
  const tone = gold ? palette.gold : GREENS[shade];
  const parts =
    kind === "fern" ? 4 + Math.floor(r() * 3) + (y > 8000 ? 2 : 0) : kind === "fan" ? 5 + 2 * Math.floor(r() * (y > 8000 ? 3 : 2)) : kind === "tooth" ? 4 + Math.floor(r() * 3) : kind === "split" ? 3 + Math.floor(r() * 3) : 0;
  return {
    k,
    y,
    kind,
    tone,
    vein: gold ? palette.cream : y > 1500 && shade > 3 && k % 3 === 0 ? palette.cream : GREENS[Math.max(0, shade - 2)],
    variegated: !gold && y > 1500 && r() < 0.3,
    length: Math.min(170, 28 + 10 * Math.sqrt(y / 100)) * (0.88 + 0.24 * r()),
    width: WIDTH[kind] * (0.9 + 0.2 * r()),
    yaw: (k % 2 ? 0.15 : Math.PI - 0.15) + (r() - 0.5) * 1.6 + Math.sin(k * GOLDEN) * 0.3,
    rise: 0.35 + r() * 0.35,
    droop: 0.5 + r() * 0.6,
    fold: 0.18 + r() * 0.25,
    parts,
    branch: y > 1600 && k % 5 === 2 ? Math.min(6, 2 + Math.floor(y / 4000)) : 0,
    twin: y > 9000 && r() < 0.4,
    bird: y > NEST_FROM && k % 15 === 2 ? BIRDS[Math.floor(r() * BIRDS.length)] : null,
    special: k % 25 === 13 ? SPECIALS[Math.floor(k / 25) % SPECIALS.length] : null,
  };
}

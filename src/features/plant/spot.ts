import { leaf, leafY, leafYaw, maturity, radius, stemAt, type Kind, type Leaf, type Route } from "./model";
import { POT, SEED_Y } from "./mesh";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Spot {
  right: number;
  fit: number;
  route: Route | null;
}

export const HOME_RIGHT = 64 + 10 + POT.rim;
export const CORNER_RIGHT = POT.rim + 8;
const GAP = 8;
const LEAF_REACH = 1.3;
const LEAF_MID = 0.7;
const STEP = 12;
const EDGE = 2;
const CLEAR = 5;
const BEND = 220;
const SETTLE = 60;
const EASE_BACK = 240;
const SQUEEZES = [1, 0.85, 0.7, 0.55, 0.4];
const SLIDE = 8;
const SEED_REACH = 18;
const FAN_SPREAD = 0.45;
const CURL: Record<Kind, number> = { drop: 0.14, lance: 0.23, tooth: 0.05, ivy: 0.05, split: 0.02, fan: 0, fern: 0 };

const specs: Leaf[] = [];
const spec = (k: number) => (specs[k] ??= leaf(k));

export function reach(lo: number, hi: number, leaves: number, shown: number, r: Route | null = null) {
  let left = Infinity;
  let right = -Infinity;
  let mid = -Infinity;
  for (let y = Math.max(0, lo); y <= Math.min(hi, shown); y += STEP) {
    const x = stemAt(y, r)[0];
    left = Math.min(left, x - radius(y, shown));
    right = Math.max(right, x + radius(y, shown));
    mid = Math.max(mid, x);
  }
  if (lo <= SEED_Y && hi >= SEED_Y && shown >= SEED_Y) {
    const x = stemAt(SEED_Y, r)[0];
    left = Math.min(left, x - SEED_REACH);
    right = Math.max(right, x + SEED_REACH);
  }
  const arm = (y: number, x: number, yaw: number, length: number, rise: number, s: Leaf) => {
    const a = leafYaw(yaw, y, r);
    const along = Math.cos(a) * Math.cos(rise);
    const side = Math.abs(Math.sin(a)) * s.width * 0.5 * length;
    const spread = (s.kind === "fan" || s.kind === "fern" ? FAN_SPREAD : Math.abs(Math.sin(a)) * s.width * 0.5 + CURL[s.kind]) * length;
    left = Math.min(left, x + Math.min(along, 0) * length * LEAF_REACH - side);
    right = Math.max(right, x + Math.max(along, 0) * length * LEAF_REACH + spread);
    mid = Math.max(mid, x + Math.max(along, 0) * length * LEAF_MID);
  };
  for (let k = 1; k <= leaves; k++) {
    const y = leafY(k);
    if (y > shown) break;
    const s = spec(k);
    const size = maturity(k, shown);
    const length = s.length * size;
    const twig = s.branch ? Math.min(230, 60 + 0.01 * y) * size : 0;
    const tall = Math.max(length * LEAF_REACH, twig);
    if (y + tall < lo || y - length * 0.6 > hi) continue;
    const x = stemAt(y, r)[0];
    arm(y, x, s.yaw, length, s.rise, s);
    if (s.twin) arm(y, x, s.yaw + Math.PI, length, s.rise, s);
    if (s.branch) arm(y, x, s.yaw + Math.PI, twig / LEAF_REACH + length * 0.6, 0, s);
  }
  return { left, right, mid };
}

export const leftReach = (lo: number, hi: number, leaves: number, shown: number, r: Route | null = null) => reach(lo, hi, leaves, shown, r).left;

function band(vh: number, bottom: number, card: Box, fit: number) {
  return { lo: (vh - bottom - card.bottom - GAP) / fit, hi: (vh - bottom - card.top + GAP) / fit };
}

function routeFor(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box, right: number, fit: number, whole: boolean): Route | null | undefined {
  const { lo, hi } = band(vh, bottom, card, fit);
  const cap = (right - EDGE) / fit;
  const shows = (r: Route | null) => (whole ? reach(0, (vh - bottom) / fit, leaves, shown, r).right <= (right - CLEAR) / fit : reach(lo, hi, leaves, shown, r).mid <= cap);
  const need = (card.right + GAP - (vw - right)) / fit;
  if (hi < 0 || lo > shown || leftReach(lo, hi, leaves, shown) >= need) return !whole || shows(null) ? null : undefined;
  const full = Math.max(lo, 40);
  const shape = { from: Math.max(0, full - BEND), full, back: hi + SETTLE, end: hi + SETTLE + EASE_BACK };
  for (const squeeze of SQUEEZES) {
    let a = Math.ceil(need);
    let b = Math.floor(cap);
    if (a > b || reach(lo, hi, leaves, shown, { ...shape, x: b, squeeze }).left < need) continue;
    while (a < b) {
      const mid = Math.floor((a + b) / 2);
      if (reach(lo, hi, leaves, shown, { ...shape, x: mid, squeeze }).left >= need) b = mid;
      else a = mid + 1;
    }
    const r = { ...shape, x: a, squeeze };
    if (shows(r)) return r;
  }
  return undefined;
}

function corner(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box, rights: number[], fit: number, whole: boolean): Spot | null {
  for (const right of rights) {
    const route = routeFor(vw, vh, bottom, leaves, shown, card, right, fit, whole);
    if (route !== undefined) return { right, fit, route };
  }
  return null;
}

export function plantSpot(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box | null, least = CORNER_RIGHT): Spot {
  if (!card) return { right: HOME_RIGHT, fit: 1, route: null };
  const whole = shown <= vh - bottom;
  if (routeFor(vw, vh, bottom, leaves, shown, card, HOME_RIGHT, 1, whole) === null) return { right: HOME_RIGHT, fit: 1, route: null };
  const rights = (step: number) => (whole ? [...new Set([...Array.from({ length: Math.floor((HOME_RIGHT - least) / step) + 1 }, (_, i) => least + i * step), HOME_RIGHT])] : [least]);
  const at = corner(vw, vh, bottom, leaves, shown, card, rights(SLIDE), 1, whole);
  if (at) return at;
  const two = rights(Infinity);
  let lo = 0;
  let hi = 1;
  let best: Spot = { right: least, fit: 0, route: null };
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    const spot = corner(vw, vh, bottom, leaves, shown, card, two, mid, whole);
    if (!spot) hi = mid;
    else {
      lo = mid;
      best = spot;
    }
  }
  return best;
}

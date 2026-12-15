import { leaf, leafY, leafYaw, maturity, radius, stemAt, type Route } from "./model";
import { POT } from "./mesh";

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
const BEND = 220;
const SETTLE = 60;
const EASE_BACK = 240;
const SQUEEZES = [1, 0.85, 0.7, 0.55, 0.4];

export function reach(lo: number, hi: number, leaves: number, shown: number, r: Route | null = null) {
  let left = Infinity;
  let right = -Infinity;
  for (let y = Math.max(0, lo); y <= Math.min(hi, shown); y += STEP) {
    const x = stemAt(y, r)[0];
    left = Math.min(left, x - radius(y, shown));
    right = Math.max(right, x);
  }
  const arm = (y: number, x: number, yaw: number, length: number, rise: number, width: number) => {
    const a = leafYaw(yaw, y, r);
    const along = Math.cos(a) * Math.cos(rise);
    const side = Math.abs(Math.sin(a)) * width * length * 0.5;
    left = Math.min(left, x + Math.min(along, 0) * length * LEAF_REACH - side);
    right = Math.max(right, x + Math.max(along, 0) * length * LEAF_MID);
  };
  for (let k = 1; k <= leaves; k++) {
    const y = leafY(k);
    if (y > shown) break;
    const s = leaf(k);
    const size = maturity(k, shown);
    const length = s.length * size;
    const twig = s.branch ? Math.min(230, 60 + 0.01 * y) * size : 0;
    const tall = Math.max(length * LEAF_REACH, twig);
    if (y + tall < lo || y - length * 0.6 > hi) continue;
    const x = stemAt(y, r)[0];
    arm(y, x, s.yaw, length, s.rise, s.width);
    if (s.twin) arm(y, x, s.yaw + Math.PI, length, s.rise, s.width);
    if (s.branch) arm(y, x, s.yaw + Math.PI, twig / LEAF_REACH + length * 0.6, 0, s.width);
  }
  return { left, right };
}

export const leftReach = (lo: number, hi: number, leaves: number, shown: number, r: Route | null = null) => reach(lo, hi, leaves, shown, r).left;

function band(vh: number, bottom: number, card: Box, fit: number) {
  return { lo: (vh - bottom - card.bottom - GAP) / fit, hi: (vh - bottom - card.top + GAP) / fit };
}

function routeFor(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box, right: number, fit: number): Route | null | undefined {
  const { lo, hi } = band(vh, bottom, card, fit);
  if (hi < 0 || lo > shown) return null;
  const need = (card.right + GAP - (vw - right)) / fit;
  if (leftReach(lo, hi, leaves, shown) >= need) return null;
  const full = Math.max(lo, 40);
  const shape = { from: Math.max(0, full - BEND), full, back: hi + SETTLE, end: hi + SETTLE + EASE_BACK };
  const cap = (right - EDGE) / fit;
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
    if (reach(lo, hi, leaves, shown, r).right <= cap) return r;
  }
  return undefined;
}

export function plantSpot(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box | null, least = CORNER_RIGHT): Spot {
  if (!card) return { right: HOME_RIGHT, fit: 1, route: null };
  if (routeFor(vw, vh, bottom, leaves, shown, card, HOME_RIGHT, 1) === null) return { right: HOME_RIGHT, fit: 1, route: null };
  const whole = routeFor(vw, vh, bottom, leaves, shown, card, least, 1);
  if (whole !== undefined) return { right: least, fit: 1, route: whole };
  let lo = 0;
  let hi = 1;
  let best: Route | null = null;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const r = routeFor(vw, vh, bottom, leaves, shown, card, least, mid);
    if (r === undefined) hi = mid;
    else {
      lo = mid;
      best = r;
    }
  }
  return { right: least, fit: lo, route: best };
}

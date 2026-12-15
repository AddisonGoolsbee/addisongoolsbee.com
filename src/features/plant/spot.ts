import { leaf, leafY, maturity, onRoute, radius, stemAt, type Kind, type Leaf, type Route } from "./model";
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
const TIGHTER = [0.3, 0.2];
const SLIDE = 8;
const SEED_REACH = 18;
const STEP_FIT = 0.03;
const SHRINK = 0.93;
const KEEP = 16;
const FAN_SPREAD = 0.45;
const CURL: Record<Kind, number> = { drop: 0.14, lance: 0.23, tooth: 0.05, ivy: 0.05, split: 0.02, fan: 0, fern: 0 };

const specs: Leaf[] = [];
const spec = (k: number) => (specs[k] ??= leaf(k));

interface Arm {
  from: number;
  to: number;
  y: number;
  x: number;
  cos: number;
  rise: number;
  length: number;
  half: number;
  spread: number;
  curl: number;
}

interface Shape {
  leaves: number;
  shown: number;
  stem: { y: number; x: number; r: number }[];
  arms: Arm[];
}

let cached: Shape | null = null;

function shapeOf(leaves: number, shown: number): Shape {
  if (cached && cached.leaves === leaves && cached.shown === shown) return cached;
  const stem = [];
  for (let y = 0; y <= shown; y += STEP) stem.push({ y, x: stemAt(y, null)[0], r: radius(y, shown) });
  const arms: Arm[] = [];
  for (let k = 1; k <= leaves; k++) {
    const y = leafY(k);
    if (y > shown) break;
    const s = spec(k);
    const length = s.length * maturity(k, shown);
    const twig = s.branch ? Math.min(230, 60 + 0.01 * y) * maturity(k, shown) : 0;
    const base = {
      from: y - length * 0.6,
      to: y + Math.max(length * LEAF_REACH, twig),
      y,
      x: stemAt(y, null)[0],
      half: s.width * 0.5,
      spread: s.kind === "fan" || s.kind === "fern" ? FAN_SPREAD : -1,
      curl: CURL[s.kind],
    };
    const cos = Math.cos(s.yaw);
    arms.push({ ...base, cos, rise: Math.cos(s.rise), length });
    if (s.twin) arms.push({ ...base, cos: -cos, rise: Math.cos(s.rise), length });
    if (s.branch) arms.push({ ...base, cos: -cos, rise: 1, length: twig / LEAF_REACH + length * 0.6 });
  }
  return (cached = { leaves, shown, stem, arms });
}

type Bend = Omit<Route, "x">;
type Visit = (x: number, on: number, left: number, right: number, mid: number) => void;

function visit(shape: Shape, lo: number, hi: number, r: Bend | null, fn: Visit) {
  const { shown } = shape;
  const point = (y: number, x: number, rad: number) => fn(x, r ? onRoute(y, r as Route) : 0, -rad, rad, 0);
  const top = Math.min(hi, shown);
  const bottom = Math.max(0, lo);
  if (bottom <= top) {
    point(bottom, stemAt(bottom, null)[0], radius(bottom, shown));
    point(top, stemAt(top, null)[0], radius(top, shown));
    for (const p of shape.stem) if (p.y > bottom && p.y < top) point(p.y, p.x, p.r);
  }
  if (lo <= SEED_Y && hi >= SEED_Y && shown >= SEED_Y) fn(stemAt(SEED_Y, null)[0], r ? onRoute(SEED_Y, r as Route) : 0, -SEED_REACH, SEED_REACH, -Infinity);
  for (const a of shape.arms) {
    if (a.to < lo || a.from > hi) continue;
    const on = r ? onRoute(a.y, r as Route) : 0;
    const c = r ? a.cos * (1 - (1 - r.squeeze) * on) : a.cos;
    const sin = Math.sqrt(1 - c * c);
    const along = c * a.rise;
    fn(
      a.x,
      on,
      Math.min(along, 0) * a.length * LEAF_REACH - sin * a.half * a.length,
      Math.max(along, 0) * a.length * LEAF_REACH + (a.spread >= 0 ? a.spread : sin * a.half + a.curl) * a.length,
      Math.max(along, 0) * a.length * LEAF_MID,
    );
  }
}

function within(shape: Shape, lo: number, hi: number, r: Route | null) {
  let left = Infinity;
  let right = -Infinity;
  let mid = -Infinity;
  visit(shape, lo, hi, r, (x0, on, l, rr, m) => {
    const x = r ? x0 + (r.x - x0) * on : x0;
    left = Math.min(left, x + l);
    right = Math.max(right, x + rr);
    mid = Math.max(mid, x + m);
  });
  return { left, right, mid };
}

function leastX(shape: Shape, lo: number, hi: number, r: Bend, need: number) {
  let x = need;
  visit(shape, lo, hi, r, (x0, on, l) => {
    if (on > 1e-9) x = Math.max(x, (need - l - x0 * (1 - on)) / on);
    else if (x0 + l < need) x = Infinity;
  });
  return Math.ceil(x - 1e-9);
}

export const reach = (lo: number, hi: number, leaves: number, shown: number, r: Route | null = null) => within(shapeOf(leaves, shown), lo, hi, r);

export const leftReach = (lo: number, hi: number, leaves: number, shown: number, r: Route | null = null) => reach(lo, hi, leaves, shown, r).left;

function band(vh: number, bottom: number, card: Box, fit: number) {
  return { lo: (vh - bottom - card.bottom - GAP) / fit, hi: (vh - bottom - card.top + GAP) / fit };
}

interface Ask {
  vw: number;
  vh: number;
  bottom: number;
  shape: Shape;
  card: Box;
  whole: boolean;
  squeezes: readonly number[];
}

function routeFor(q: Ask, right: number, fit: number): Route | null | undefined {
  const { vw, vh, bottom, shape, card, whole } = q;
  const { lo, hi } = band(vh, bottom, card, fit);
  const cap = (right - EDGE) / fit;
  const shows = (r: Route | null) => (whole ? within(shape, 0, (vh - bottom) / fit, r).right <= (right - CLEAR) / fit : within(shape, lo, hi, r).mid <= cap);
  const need = (card.right + GAP - (vw - right)) / fit;
  if (hi < 0 || lo > shape.shown || within(shape, lo, hi, null).left >= need) return !whole || shows(null) ? null : undefined;
  const full = Math.max(lo, 40);
  const bend = { from: Math.max(0, full - BEND), full, back: hi + SETTLE, end: hi + SETTLE + EASE_BACK };
  for (const squeeze of q.squeezes) {
    const x = leastX(shape, lo, hi, { ...bend, squeeze }, need);
    if (x > Math.floor(cap)) continue;
    const r = { ...bend, x, squeeze };
    if (shows(r)) return r;
  }
  return undefined;
}

function slide(q: Ask, rights: readonly number[], fit: number): Spot | null {
  for (const right of rights) {
    const route = routeFor(q, right, fit);
    if (route !== undefined) return { right, fit, route };
  }
  return null;
}

function solve(q: Ask, rights: readonly number[], most = 1): Spot {
  const ends = [...new Set([rights[0], rights[rights.length - 1]])];
  const fits = (f: number) => ends.some((right) => routeFor(q, right, f) !== undefined);
  if (fits(most)) return slide(q, rights, most)!;
  let lo = most;
  do lo *= SHRINK;
  while (lo > 0.01 && !fits(lo));
  if (lo <= 0.01) return { right: rights[0], fit: 0, route: null };
  let hi = lo / SHRINK;
  for (let i = 0; i < 4; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return slide(q, rights, lo)!;
}

const spots = new Map<string, Spot>();

export function plantSpot(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box | null, least = CORNER_RIGHT, prev: Spot | null = null): Spot {
  if (!card) return { right: HOME_RIGHT, fit: 1, route: null };
  const ask = askFor(vw, vh, bottom, leaves, shown, card, least);
  const key = [vw, vh, bottom, leaves, shown, card.left, card.top, card.right, card.bottom, least].join();
  let best = spots.get(key);
  if (!best) {
    best = place(ask);
    if (spots.size >= KEEP) spots.delete(spots.keys().next().value!);
    spots.set(key, best);
  }
  if (!prev || !prev.fit) return best;
  const fit = Math.min(prev.fit * (1 + STEP_FIT), Math.max(prev.fit * (1 - STEP_FIT), best.fit));
  const right = Math.min(prev.right + SLIDE, Math.max(prev.right - SLIDE, best.right));
  if (fit === best.fit && right === best.right) return best;
  const q = ask.q.whole ? ask.q : { ...ask.q, squeezes: [...SQUEEZES, ...TIGHTER].filter((s) => s <= (best.route?.squeeze ?? 1)) };
  const spill = (spot: Spot) => within(q.shape, 0, (vh - bottom) / spot.fit, spot.route).right * spot.fit - spot.right;
  const limit = spill(best);
  const fits = fit > prev.fit ? Array.from({ length: 7 }, (_, i) => fit - ((fit - prev.fit) * i) / 6) : [fit];
  for (const f of fits) {
    let pick: Spot | null = null;
    let lowest = limit;
    for (const at of new Set([right, prev.right, ...ask.rights]))
      for (const squeeze of q.squeezes) {
        const route = routeFor({ ...q, squeezes: [squeeze] }, at, f);
        if (route === undefined) continue;
        const spot = { right: at, fit: f, route };
        if (q.whole) return spot;
        const over = spill(spot);
        if (over <= lowest) [pick, lowest] = [spot, over];
      }
    if (pick) return pick;
  }
  return best;
}

function askFor(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box, least: number) {
  const whole = shown <= vh - bottom;
  const q: Ask = { vw, vh, bottom, shape: shapeOf(leaves, shown), card, whole, squeezes: SQUEEZES };
  const rights = whole ? [...new Set([...Array.from({ length: Math.floor((HOME_RIGHT - least) / SLIDE) + 1 }, (_, i) => least + i * SLIDE), HOME_RIGHT])] : [least];
  return { q, rights };
}

function place({ q, rights }: ReturnType<typeof askFor>): Spot {
  if (routeFor(q, HOME_RIGHT, 1) === null) return { right: HOME_RIGHT, fit: 1, route: null };
  return solve(q, rights);
}

import { leaf, leafY, LEAN_RISE, leanAt, maturity, onRoute, radius, stemAt, type Kind, type Leaf, type Route } from "./model";
import { POT, SEED_Y } from "./mesh";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Spot {
  right: number;
  bottom: number;
  fit: number;
  route: Route | null;
}

const SNUG = 2;
const INK = 4;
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
const SEED_REACH = 18;
const STEP_FIT = 0.03;
const SHRINK = 0.93;
const KEEP = 16;
const STAY = 1e6;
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
  const point = (y: number, x: number, rad: number) => fn(x + leanAt(y, r), r ? onRoute(y, r as Route) : 0, -rad, rad, 0);
  const top = Math.min(hi, shown);
  const bottom = Math.max(0, lo);
  if (bottom <= top) {
    point(bottom, stemAt(bottom, null)[0], radius(bottom, shown));
    point(top, stemAt(top, null)[0], radius(top, shown));
    for (const p of shape.stem) if (p.y > bottom && p.y < top) point(p.y, p.x, p.r);
  }
  if (lo <= SEED_Y && hi >= SEED_Y && shown >= SEED_Y) fn(stemAt(SEED_Y, null)[0] + leanAt(SEED_Y, r), r ? onRoute(SEED_Y, r as Route) : 0, -SEED_REACH, SEED_REACH, -Infinity);
  for (const a of shape.arms) {
    if (a.to < lo || a.from > hi) continue;
    const on = r ? onRoute(a.y, r as Route) : 0;
    const c = r ? a.cos * (1 - (1 - r.squeeze) * on) : a.cos;
    const sin = Math.sqrt(1 - c * c);
    const along = c * a.rise;
    fn(
      a.x + leanAt(a.y, r),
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
    const x = r ? x0 + (r.shift ? r.x : r.x - x0) * on : x0;
    left = Math.min(left, x + l);
    right = Math.max(right, x + rr);
    mid = Math.max(mid, x + m);
  });
  return { left, right, mid };
}

function leastX(shape: Shape, lo: number, hi: number, r: Bend, need: number) {
  let x = r.shift ? -Infinity : need;
  visit(shape, lo, hi, r, (x0, on, l) => {
    if (on > 1e-9) x = Math.max(x, (need - l - (r.shift ? x0 : x0 * (1 - on))) / on);
    else if (x0 + l < need) x = Infinity;
  });
  return Math.ceil(x - 1e-9);
}

export const reach = (lo: number, hi: number, leaves: number, shown: number, r: Route | null = null) => within(shapeOf(leaves, shown), lo, hi, r);

export const leftReach = (lo: number, hi: number, leaves: number, shown: number, r: Route | null = null) => reach(lo, hi, leaves, shown, r).left;

const BAND = 40;
const FINEST = 20;

export function plantBoxes(vw: number, vh: number, leaves: number, shown: number, spot: Spot): Box[] {
  const { right, bottom, fit, route } = spot;
  if (!fit) return [];
  const x = vw - right;
  const y = vh - bottom;
  const top = Math.min(shown, y / fit);
  const boxes: Box[] = [{ left: x - POT.rim * fit, right: x + POT.rim * fit, top: y, bottom: y + POT.depth * fit }];
  const step = Math.max(BAND, FINEST / fit);
  for (let lo = 0; lo < top; lo += step) {
    const hi = Math.min(top, lo + step);
    const r = reach(lo, hi, leaves, shown, route);
    boxes.push({ left: x + r.left * fit, right: x + r.right * fit, top: y - hi * fit, bottom: y - lo * fit });
  }
  return boxes;
}

export const potRight = (edge: number, fit: number) => edge + SNUG + INK + POT.rim * fit;
export const potBottom = (bottom: number, fit: number) => bottom - POT.depth * (1 - fit);

function mostX(shape: Shape, lo: number, hi: number, r: Bend, cap: number) {
  let x = Infinity;
  visit(shape, lo, hi, r, (x0, on, _, rr) => {
    if (on > 1e-9) x = Math.min(x, (cap - rr - (r.shift ? x0 : x0 * (1 - on))) / on);
    else if (x0 + rr > cap) x = -Infinity;
  });
  return Math.floor(x + 1e-9);
}

interface Ask {
  vw: number;
  vh: number;
  bottom: number;
  edge: number;
  shape: Shape;
  card: Box | null;
  whole: boolean;
  squeezes: readonly number[];
}

const at = (q: Ask, fit: number) => ({ right: potRight(q.edge, fit), bottom: potBottom(q.bottom, fit) });

function routeFor(q: Ask, fit: number): Route | null | undefined {
  const { vw, vh, shape, card, whole } = q;
  const { right, bottom } = at(q, fit);
  const lo = card ? (vh - bottom - card.bottom - GAP) / fit : Infinity;
  const hi = card ? (vh - bottom - card.top + GAP) / fit : -Infinity;
  const need = card ? (card.right + GAP - (vw - right)) / fit : -Infinity;
  const cap = (right - EDGE) / fit;
  const edge = (right - CLEAR) / fit;
  const top = (vh - bottom) / fit;
  const near = hi >= 0 && lo <= shape.shown;
  const blocked = near && within(shape, lo, hi, null).left < need;
  const shows = (r: Route | null) => (whole ? within(shape, 0, top, r).right <= edge : within(shape, lo, hi, r).mid <= cap);
  if (!blocked && (!whole || shows(null))) return null;
  const full = Math.max(lo, 40);
  const from = Math.max(0, full - BEND);
  const lean = { from: 0, full: LEAN_RISE, back: STAY, end: STAY + 1, shift: true };
  const below = blocked && whole ? Math.min(0, mostX(shape, 0, from, { ...lean, squeeze: 1 }, edge)) : 0;
  const bends = whole
    ? [...(blocked ? [{ from, full, back: STAY, end: STAY + 1, lean: below }] : []), lean]
    : [{ from, full, back: hi + SETTLE, end: hi + SETTLE + EASE_BACK }];
  for (const squeeze of q.squeezes)
    for (const bend of bends) {
      const b = { ...bend, squeeze };
      const least = near ? leastX(shape, lo, hi, b, need) : -Infinity;
      const most = whole ? mostX(shape, 0, top, b, edge) : Math.floor(cap);
      if (least > most) continue;
      const r = { ...b, x: Math.min(most, Math.max(least, 0)) };
      if (shows(r)) return r;
    }
  return undefined;
}

function solve(q: Ask): Spot {
  const spot = (fit: number) => ({ ...at(q, fit), fit, route: routeFor(q, fit)! });
  if (routeFor(q, 1) !== undefined) return spot(1);
  let lo = 1;
  do lo *= SHRINK;
  while (lo > 0.01 && routeFor(q, lo) === undefined);
  if (lo <= 0.01) return { ...at(q, 1), fit: 0, route: null };
  let hi = lo / SHRINK;
  for (let i = 0; i < 4; i++) {
    const mid = (lo + hi) / 2;
    if (routeFor(q, mid) !== undefined) lo = mid;
    else hi = mid;
  }
  return spot(lo);
}

const spots = new Map<string, Spot>();

export function plantSpot(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box | null, edge = 0, prev: Spot | null = null): Spot {
  const q: Ask = { vw, vh, bottom, edge, shape: shapeOf(leaves, shown), card, whole: shown <= vh - bottom, squeezes: SQUEEZES };
  const key = [vw, vh, bottom, leaves, shown, card && [card.left, card.top, card.right, card.bottom], edge].join();
  let best = spots.get(key);
  if (!best) {
    best = solve(q);
    if (spots.size >= KEEP) spots.delete(spots.keys().next().value!);
    spots.set(key, best);
  }
  if (!prev || !prev.fit) return best;
  const fit = Math.min(prev.fit * (1 + STEP_FIT), Math.max(prev.fit * (1 - STEP_FIT), best.fit));
  if (fit === best.fit) return best;
  const ask = q.whole ? q : { ...q, squeezes: [...SQUEEZES, ...TIGHTER].filter((s) => s <= (best.route?.squeeze ?? 1)) };
  const spill = (spot: Spot) => within(ask.shape, 0, (vh - spot.bottom) / spot.fit, spot.route).right * spot.fit - spot.right;
  const limit = spill(best);
  const fits = fit > prev.fit ? Array.from({ length: 7 }, (_, i) => fit - ((fit - prev.fit) * i) / 6) : [fit];
  for (const f of fits) {
    let pick: Spot | null = null;
    let lowest = limit;
    for (const squeeze of ask.squeezes) {
      const route = routeFor({ ...ask, squeezes: [squeeze] }, f);
      if (route === undefined) continue;
      const spot = { ...at(ask, f), fit: f, route };
      if (ask.whole) return spot;
      const over = spill(spot);
      if (over <= lowest) [pick, lowest] = [spot, over];
    }
    if (pick) return pick;
  }
  return best;
}

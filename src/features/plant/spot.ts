import { branchYaw, FAN_SPREAD, leaf, LEAF_REACH, leafY, leafYaw, leftRoom, maturity, radius, rightRoom, ROOM, sideOf, trim, twigOf, type Leaf } from "./model";
import { BLOOM_REACH, PETAL_MOST, POT, SEED_Y } from "./mesh";
import type { Box } from "./bounds";

export interface Spot {
  right: number;
  bottom: number;
  fit: number;
  rooms: [number, number];
}

export const EDGE_GAP = 8;
export const CARD_GAP = 4;
const INK = 4;
const STEP = 12;
const SEED_REACH = 18;
const FIT_AT = 1140;
const FIT_MIN = 0.45;
const FIT_MAX = 1.5;

export const plantFit = (vw: number, vh: number) => Math.min(FIT_MAX, Math.max(FIT_MIN, Math.sqrt(vw * vh) / FIT_AT));

const specs: Leaf[] = [];
const spec = (k: number) => (specs[k] ??= leaf(k));

interface Arm {
  from: number;
  to: number;
  left: number;
  right: number;
}

interface Shape {
  leaves: number;
  shown: number;
  left: number;
  right: number;
  stem: { y: number; r: number }[];
  arms: Arm[];
}

let cached: Shape | null = null;

function arm(y: number, yaw: number, along: number, side: number, length: number, stem: number): Arm {
  const c = Math.cos(yaw);
  const s = Math.abs(Math.sin(yaw));
  return { from: y - length * 0.6, to: y + length * LEAF_REACH, left: Math.min(0, c * along) - s * side - stem, right: Math.min(rightRoom(), Math.max(0, c * along) + s * side + stem) };
}

function shapeOf(leaves: number, shown: number): Shape {
  if (cached && cached.leaves === leaves && cached.shown === shown && cached.left === leftRoom() && cached.right === rightRoom()) return cached;
  const stem = [];
  for (let y = 0; y <= shown; y += STEP) stem.push({ y, r: radius(y, shown) });
  const arms: Arm[] = [];
  for (let k = 1; k <= leaves; k++) {
    const y = leafY(k);
    if (y > shown) break;
    const s = spec(k);
    const size = maturity(k, shown);
    const along = Math.cos(s.rise) * s.length * size * LEAF_REACH;
    const side = sideOf(s) * s.length * size;
    const length = s.length * size;
    const stem = radius(y, shown);
    arms.push(arm(y, leafYaw(s), along, side, length, stem));
    if (s.twin) arms.push(arm(y, leafYaw(s, s.yaw + Math.PI), along, side, length, stem));
    if (s.branch) {
      const twig = twigOf(s) * size;
      arms.push({ ...arm(y, branchYaw(s), twig + length * 0.6 * LEAF_REACH, FAN_SPREAD * length, twig + length, stem), right: rightRoom() });
    }
  }
  return (cached = { leaves, shown, left: leftRoom(), right: rightRoom(), stem, arms });
}

export function reach(lo: number, hi: number, leaves: number, shown: number) {
  const shape = shapeOf(leaves, shown);
  let left = Infinity;
  let right = -Infinity;
  const top = Math.min(hi, shown);
  const bottom = Math.max(0, lo);
  const at = (r: number) => {
    left = Math.min(left, -r);
    right = Math.max(right, r);
  };
  if (bottom <= top) {
    at(radius(bottom, shown));
    at(radius(top, shown));
    for (const p of shape.stem) if (p.y > bottom && p.y < top) at(p.r);
  }
  if (lo <= SEED_Y && hi >= SEED_Y && shown >= SEED_Y) at(SEED_REACH);
  for (const a of shape.arms) {
    if (a.to < lo || a.from > hi) continue;
    left = Math.min(left, a.left);
    right = Math.max(right, a.right);
  }
  return { left, right };
}

const BAND = 40;
const FINEST = 20;

export function plantBoxes(vw: number, vh: number, leaves: number, shown: number, spot: Spot): Box[] {
  const { right, bottom, fit } = spot;
  const x = vw - right;
  const y = vh - bottom;
  const top = Math.min(shown, y / fit);
  const boxes: Box[] = [{ left: x - POT.rim * fit, right: x + POT.rim * fit, top: y, bottom: y + POT.depth * fit }];
  const step = Math.max(BAND, FINEST / fit);
  for (let lo = 0; lo < top; lo += step) {
    const hi = Math.min(top, lo + step);
    const r = reach(lo, hi, leaves, shown);
    boxes.push({ left: x + r.left * fit, right: x + r.right * fit, top: y - hi * fit, bottom: y - lo * fit });
  }
  return boxes;
}

export const potRight = (fit: number, room = ROOM) => EDGE_GAP + INK + room * fit;

const SLACK = 2;
const sides = [POT.rim];
function need(leaves: number, bloom: boolean) {
  for (let k = sides.length; k <= leaves; k++) {
    const s = spec(k);
    const side = sideOf(s) * s.length;
    sides.push(Math.max(sides[k - 1], side + trim(Math.cos(s.rise) * s.length * LEAF_REACH, side)));
  }
  return Math.max(sides[Math.max(0, leaves)], bloom ? PETAL_MOST * BLOOM_REACH + 4 : 0) + SLACK;
}

export function plantSpot(vw: number, vh: number, ground: number, card: number | null, leaves: number, bloom: boolean): Spot {
  const fit = plantFit(vw, vh);
  if (card === null) return { fit, rooms: [Infinity, ROOM], right: potRight(fit), bottom: ground - POT.depth * (1 - fit) };
  const wide = need(leaves, bloom);
  const right = Math.max(ROOM, wide);
  const room = vw - EDGE_GAP - 2 * INK - CARD_GAP - card;
  const fits = Math.max(0, Math.min(fit, room / (right + wide)));
  return { fit: fits, rooms: [fits ? room / fits - right : 0, right], right: potRight(fits, right), bottom: ground - POT.depth * (1 - fits) };
}

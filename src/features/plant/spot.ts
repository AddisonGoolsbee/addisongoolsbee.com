import { bandKey, branchYaw, FAN_SPREAD, leaf, LEAF_REACH, leafY, leafYaw, maturity, poseOf, radius, ROOM, sideOf, twigOf, type Band, type Leaf } from "./model";
import { POT, SEED_Y } from "./mesh";
import type { Box } from "./bounds";

export interface Spot {
  right: number;
  bottom: number;
  fit: number;
  band: Band | null;
}

export const EDGE_GAP = 8;
export const BEHIND = 16;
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
  band: string;
  stem: { y: number; r: number }[];
  arms: Arm[];
}

let cached: Shape | null = null;

function arm(y: number, yaw: number, along: number, side: number, length: number, stem: number): Arm {
  const c = Math.cos(yaw);
  const s = Math.abs(Math.sin(yaw));
  return { from: y - length * 0.6, to: y + length * LEAF_REACH, left: Math.min(0, c * along) - s * side - stem, right: Math.min(ROOM, Math.max(0, c * along) + s * side + stem) };
}

function shapeOf(leaves: number, shown: number): Shape {
  if (cached && cached.leaves === leaves && cached.shown === shown && cached.band === bandKey()) return cached;
  const stem = [];
  for (let y = 0; y <= shown; y += STEP) stem.push({ y, r: radius(y, shown) });
  const arms: Arm[] = [];
  for (let k = 1; k <= leaves; k++) {
    const y = leafY(k);
    if (y > shown) break;
    const s = spec(k);
    const size = maturity(k, shown);
    const [yaw, rise] = poseOf(s, leafYaw(s));
    const along = Math.cos(rise) * s.length * size * LEAF_REACH;
    const side = sideOf(s) * s.length * size;
    const length = s.length * size;
    const stem = radius(y, shown);
    arms.push(arm(y, yaw, along, side, length, stem));
    if (s.twin) {
      const [back, up] = poseOf(s, leafYaw(s, s.yaw + Math.PI));
      arms.push(arm(y, back, Math.cos(up) * s.length * size * LEAF_REACH, side, length, stem));
    }
    if (s.branch) {
      const twig = twigOf(s) * size;
      arms.push({ ...arm(y, branchYaw(s), twig + length * 0.6 * LEAF_REACH, FAN_SPREAD * length, twig + length, stem), right: ROOM });
    }
  }
  return (cached = { leaves, shown, band: bandKey(), stem, arms });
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

export const potRight = (fit: number) => EDGE_GAP + INK + ROOM * fit;

export function plantSpot(vw: number, vh: number, ground: number, card: Box | null): Spot {
  const fit = plantFit(vw, vh);
  const right = potRight(fit);
  const bottom = ground - POT.depth * (1 - fit);
  const base = vh - bottom;
  const band = card && { lo: (base - card.bottom) / fit, hi: (base - card.top) / fit, left: (vw - right - card.right + BEHIND - INK) / fit };
  return { fit, right, bottom, band };
}

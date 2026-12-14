import { leaf, leafY, maturity, radius, stemAt } from "./model";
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
  slack: number;
}

export const HOME_RIGHT = 64 + 10 + POT.rim;
export const CORNER_RIGHT = POT.rim + 8;
const GAP = 16;
const LEAF_REACH = 1.3;
const STEP = 12;

export function leftReach(lo: number, hi: number, leaves: number, shown: number) {
  const top = Math.min(hi, shown);
  let most = 0;
  for (let y = Math.max(0, lo); y <= top; y += STEP) most = Math.min(most, stemAt(y)[0] - radius(y, shown));
  for (let k = 1; k <= leaves; k++) {
    const y = leafY(k);
    if (y > shown) break;
    const s = leaf(k);
    const length = s.length * maturity(k, shown) * LEAF_REACH;
    if (y + length < lo || y - length * 0.6 > hi) continue;
    const out = Math.min(Math.cos(s.yaw), 0) * Math.cos(s.rise) * length;
    most = Math.min(most, stemAt(y)[0] + out - Math.abs(Math.sin(s.yaw)) * s.width * length * 0.5);
  }
  return most;
}

function clear(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box, right: number, fit: number) {
  const lo = (vh - bottom - card.bottom - GAP) / fit;
  const hi = (vh - bottom - card.top + GAP) / fit;
  if (hi < 0 || lo > shown) return true;
  return vw - right + fit * leftReach(lo, hi, leaves, shown) >= card.right + GAP;
}

function slackOf(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box, right: number, fit: number) {
  let slack = 0;
  while (slack < vw && clear(vw, vh, bottom, leaves, shown, card, right + slack + 4, fit)) slack += 4;
  return slack;
}

export function plantSpot(vw: number, vh: number, bottom: number, leaves: number, shown: number, card: Box | null, least = CORNER_RIGHT): Spot {
  if (!card) return { right: HOME_RIGHT, fit: 1, slack: vw };
  for (let right = HOME_RIGHT; right >= least; right -= 4)
    if (clear(vw, vh, bottom, leaves, shown, card, right, 1)) return { right, fit: 1, slack: slackOf(vw, vh, bottom, leaves, shown, card, right, 1) };
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (clear(vw, vh, bottom, leaves, shown, card, least, mid)) lo = mid;
    else hi = mid;
  }
  return { right: least, fit: lo, slack: lo ? slackOf(vw, vh, bottom, leaves, shown, card, least, lo) : 0 };
}

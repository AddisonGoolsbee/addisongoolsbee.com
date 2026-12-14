export const SPROUT = 0.22;
export const LEAF_OPEN = 0.3;
const RISE = 0.16;
const LAND = 0.26;
const HOP = 9;
const SETTLE = 0.6;
const PASS = 0.32;
const TALL = 0.55;

export interface PotPose {
  rise: number;
  sx: number;
  sy: number;
}

export const REST: PotPose = { rise: 0, sx: 1, sy: 1 };

const squashed = (rise: number, sy: number): PotPose => ({ rise, sx: 1 / Math.sqrt(sy), sy });

export function potPose(t: number, below: number): PotPose {
  if (t < RISE) {
    const u = t / RISE;
    return squashed(-below + (below + HOP) * (1 - (1 - u) ** 2), 1.28 - 0.2 * u);
  }
  if (t < LAND) {
    const u = (t - RISE) / (LAND - RISE);
    return squashed(HOP * (1 - u * u), 1.08 - 0.04 * u);
  }
  const s = t - LAND;
  return squashed(0, 1 - 0.24 * Math.exp(-9 * s) * Math.cos(20 * s));
}

const short = (target: number, reach: number) => target <= reach * 1.2;
const growFor = (target: number) => Math.min(0.5, 0.25 + target / 2400);
const backOut = (u: number) => 1 + 2.3 * (u - 1) ** 3 + 1.3 * (u - 1) ** 2;

export function stemHeight(t: number, target: number, reach: number) {
  const s = t - SPROUT;
  if (s <= 0) return 0;
  if (short(target, reach)) return target * backOut(Math.min(1, s / growFor(target)));
  if (s < PASS) {
    const v = s / PASS;
    return reach * (1.5 * v - 0.5 * v * v);
  }
  return reach * (target / reach) ** Math.min(1, (s - PASS) / (TALL - PASS));
}

export const entranceEnd = (target: number, reach: number) => Math.max(SETTLE, SPROUT + (short(target, reach) ? growFor(target) : TALL) + LEAF_OPEN);

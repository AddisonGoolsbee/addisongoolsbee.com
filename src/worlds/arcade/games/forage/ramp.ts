export const RUN_SECONDS = 180;
export const LANTERN_AT = 0.6;
export const INSPECT_TIME_SCALE = 0.5;
const DUSK_FROM = 0.05;
const DUSK_TO = LANTERN_AT + 0.15;
const DAY_RADIUS = 30;
export const LANTERN_START = 11;
export const LANTERN_END = 3.2;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};

export const sunlight = (t: number) => 1 - Math.pow(smooth((t - DUSK_FROM) / (DUSK_TO - DUSK_FROM)), 1.5);

export const lanternLit = (t: number) => t >= LANTERN_AT;

export function lightRadius(t: number) {
  if (!lanternLit(t)) return DAY_RADIUS;
  const k = clamp01((t - LANTERN_AT) / (1 - LANTERN_AT));
  return LANTERN_START + (LANTERN_END - LANTERN_START) * Math.pow(k, 0.8);
}

export function twinTiers(e: number): [number, number] {
  if (e < 0.18) return [1, 1];
  if (e < 0.42) return [1, 2];
  if (e < 0.68) return [2, 3];
  return [3, 4];
}

export const deadlyShare = (e: number) => 0.3 + 0.3 * clamp01(e);

export const strangerShare = (e: number) => Math.max(0, 0.7 - 1.2 * e);

export const twinSpread = (e: number) => 7 - 6 * clamp01(e);

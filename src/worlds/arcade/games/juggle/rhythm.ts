const NOMINAL_BEATS = [0.95, 0.62, 0.5, 0.44, 0.4, 0.35, 0.3, 0.27, 0.24];
const MAX_FLIGHT = 2.1;
const MIN_FLIGHT = 0.3;

export const MAX_BALLS = NOMINAL_BEATS.length;
export const ADD_AT = [4, 12, 24, 40, 60, 84, 112, 144];

export const flightTime = (balls: number) => Math.min(balls * NOMINAL_BEATS[balls - 1], MAX_FLIGHT);
export const beatOf = (balls: number) => flightTime(balls) / balls;

export interface CatchWindow {
  early: number;
  late: number;
  perfect: number;
}

export function catchWindow(catches: number): CatchWindow {
  const shrink = Math.pow(0.991, catches);
  const warmup = 0.08 * Math.max(0, 1 - catches / 8);
  const early = Math.max(0.06, 0.14 * shrink) + warmup;
  return { early, late: Math.max(0.075, 0.18 * shrink) + warmup, perfect: Math.max(0.035, early * 0.3) };
}

export const assistFor = (catches: number) => Math.max(0.55, 1 - catches / 250);

export const multiplier = (combo: number) => Math.min(8, 1 + Math.floor(combo / 10));

export const catchPoints = (balls: number, perfect: boolean, combo: number) =>
  balls * (perfect ? 2 : 1) * multiplier(combo);

export function snapArrival(
  raw: number,
  launch: number,
  others: number[],
  beat: number,
  anchor: number,
  assist: number,
) {
  const k = Math.round((raw - anchor) / beat);
  const slot = [k, k - 1, k + 1]
    .map((i) => anchor + i * beat)
    .filter(
      (s) =>
        Math.abs(s - raw) <= beat * 0.75 &&
        s - launch >= MIN_FLIGHT &&
        others.every((o) => Math.abs(o - s) >= beat * 0.45),
    )
    .sort((a, b) => Math.abs(a - raw) - Math.abs(b - raw))[0];
  return slot === undefined ? raw : raw + (slot - raw) * assist;
}

export function openArrival(from: number, span: number, others: number[]) {
  let best = from;
  let bestGap = -1;
  for (let t = from; t <= from + span + 1e-9; t += 0.02) {
    const gap = Math.min(Infinity, ...others.map((o) => Math.abs(o - t)));
    if (gap > bestGap + 1e-9) {
      best = t;
      bestGap = gap;
    }
  }
  return best;
}

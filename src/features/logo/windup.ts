export const SPIN_AT = 5;
export const WARM_SPIN_AT = 2;
export const SPARKS_AFTER = 4;
export const RATTLE_AFTER = 6;
export const LIFT_AFTER = 8;
export const MAX_SPIN = 38;

const TAU = Math.PI * 2;

export interface Wind {
  spin: number;
  sparks: number;
  rattle: number;
  lift: boolean;
}

export function wind(held: number, warm: boolean): Wind {
  const u = held - (warm ? WARM_SPIN_AT : SPIN_AT);
  if (u < 0) return { spin: 0, sparks: 0, rattle: 0, lift: false };
  return {
    spin: Math.min(MAX_SPIN, 1.5 + 1.2 * u + 0.55 * u * u),
    sparks: u < SPARKS_AFTER ? 0 : 10 + 40 * (u - SPARKS_AFTER),
    rattle: u < RATTLE_AFTER ? 0 : Math.min(1, (u - RATTLE_AFTER) / (LIFT_AFTER - RATTLE_AFTER)) * 2.5,
    lift: u >= LIFT_AFTER,
  };
}

export const upright = (angle: number) => Math.ceil(angle / TAU - 1e-6) * TAU;

export const TIPS: [number, number][] = [
  [1.62, 21.53],
  [7.9, 5.73],
  [16.5, 26.2],
  [29.98, 17.58],
  [30.4, 5.73],
];

export function tip(i: number, angle: number, size: number) {
  const [tx, ty] = TIPS[i];
  const x = ((tx - 16) / 32) * size;
  const y = ((ty - 16) / 32) * size;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c - y * s, y: x * s + y * c };
}

export function fan(count: number, from: { x: number; y: number }, w: number, h: number) {
  const aim = Math.atan2(h * 0.55 - from.y, w * 0.5 - from.x);
  if (count === 1) return [aim];
  const spread = Math.PI * 0.55;
  return Array.from({ length: count }, (_, i) => aim - spread / 2 + (spread * i) / (count - 1));
}

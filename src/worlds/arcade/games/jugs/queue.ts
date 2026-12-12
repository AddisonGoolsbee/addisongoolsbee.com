import type { Kind } from "./physics";
import type { Rand } from "./rng";

export interface Upcoming {
  kind: Kind;
  gilded: boolean;
}

export const SUPPLY = 10;

export interface Forecast {
  dir: number;
  strength: number;
}

export function dealJugs(rand: Rand, count = SUPPLY): Upcoming[] {
  const out: Upcoming[] = [];
  for (let i = 0; i < count; i++) {
    const r = rand();
    out.push({ kind: i === 0 || r < 0.42 ? "full" : r < 0.72 ? "half" : "empty", gilded: false });
  }
  if (count > 4 && rand() < 0.5) out[3 + Math.floor(rand() * (count - 3))].gilded = true;
  return out;
}

export const forecastFor = (rand: Rand): Forecast => ({ dir: rand() < 0.5 ? -1 : 1, strength: 1 + Math.floor(rand() * 5) });

export const windForce = (strength: number) => 0.3 * strength ** 1.25;

export function gustProfile(t: number) {
  if (t <= 0 || t >= 1) return 0;
  const ramp = Math.min(1, t / 0.25, (1 - t) / 0.2);
  const eased = ramp * ramp * (3 - 2 * ramp);
  return eased * (1 + 0.28 * Math.sin(t * 17) + 0.16 * Math.sin(t * 43));
}

import type { Rng } from "../../casino/rng";
import type { Picture } from "../../casino/glyphs";

export const PAY: Record<Picture, number> = { saucer: 1, comet: 2, moon: 3, rocket: 5, planet: 10, crystal: 25 };
export const SIZE: Record<Picture, number> = { saucer: 14, comet: 11, moon: 9, rocket: 7, planet: 5, crystal: 3 };
const ORDER: Picture[] = ["saucer", "rocket", "comet", "moon", "saucer", "crystal", "comet", "planet", "saucer", "moon", "comet", "rocket"];

export interface Segment {
  p: Picture;
  from: number;
  to: number;
}

const total = ORDER.reduce((s, p) => s + SIZE[p], 0);
export const STRIP: readonly Segment[] = ORDER.reduce<Segment[]>((list, p) => {
  const from = list.length ? list[list.length - 1].to : 0;
  return [...list, { p, from, to: from + SIZE[p] / total }];
}, []);

export const OFFSETS = [0, 0.37, 0.71];
export const LAPS_PER_SECOND = 0.9;
export const SPEED_STEP = 1.12;
export const SPEED_CAP = 2.5;
export const speedFor = (streak: number) => LAPS_PER_SECOND * Math.min(SPEED_CAP, SPEED_STEP ** streak);

export const wrap = (x: number) => ((x % 1) + 1) % 1;
export const segmentAt = (pos: number) => STRIP.find((s) => wrap(pos) >= s.from && wrap(pos) < s.to) ?? STRIP[STRIP.length - 1];

export const payFor = (stops: readonly Picture[]) => (stops.length === 3 && stops[0] === stops[1] && stops[1] === stops[2] ? PAY[stops[0]] : 0);

const centreOf = (p: Picture) => STRIP.filter((s) => s.p === p).map((s) => (s.from + s.to) / 2);

const gauss = (rng: Rng) => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());

export function aimedStop(rng: Rng, target: Picture, sigmaMs: number, speed: number) {
  const centres = centreOf(target);
  const c = centres[Math.floor(rng.next() * centres.length)];
  return segmentAt(c + (gauss(rng) * sigmaMs * speed) / 1000).p;
}

export function spinOnce(rng: Rng, first: Picture | null, sigmaMs: number, speed: number) {
  if (first === null) return payFor([0, 1, 2].map(() => segmentAt(rng.next()).p));
  const a = aimedStop(rng, first, sigmaMs, speed);
  const b = aimedStop(rng, a, sigmaMs, speed);
  if (b !== a) return 0;
  return payFor([a, b, aimedStop(rng, a, sigmaMs, speed)]);
}

export function returnOf(rng: Rng, target: Picture | null, sigmaMs: number, spins: number, ramp = true) {
  let back = 0;
  let streak = 0;
  for (let i = 0; i < spins; i++) {
    const g = spinOnce(rng, target, sigmaMs, speedFor(ramp ? streak : 0));
    back += g;
    streak = g > 0 ? streak + 1 : 0;
  }
  return back / spins;
}

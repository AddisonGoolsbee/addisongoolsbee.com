import type { Rng } from "../../../../vendor/chipstack/lib/rng";

export const ROUNDS = 6;
export const swapsFor = (round: number) => 4 + 2 * round;
export const swapMs = (round: number) => Math.max(150, 380 - 45 * round);

export function plan(rng: Rng, round: number): [number, number][] {
  return Array.from({ length: swapsFor(round) }, () => {
    const a = rng.int(0, 2);
    return [a, (a + rng.int(1, 2)) % 3];
  });
}

export function follow(start: number, swaps: readonly (readonly [number, number])[]) {
  let at = start;
  for (const [a, b] of swaps) at = at === a ? b : at === b ? a : at;
  return at;
}

export const potAfter = (bet: number, wins: number) => bet * 2 ** wins;

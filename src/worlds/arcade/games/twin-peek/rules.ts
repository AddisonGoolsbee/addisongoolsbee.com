import type { Rng } from "../../../../vendor/chipstack/lib/rng";
import { PICTURES, type Picture } from "../../casino/glyphs";

export const LADDER: readonly { pairs: number; misses: number; peek: number }[] = [
  { pairs: 3, misses: 3, peek: 1600 },
  { pairs: 4, misses: 3, peek: 1500 },
  { pairs: 6, misses: 4, peek: 1400 },
  { pairs: 8, misses: 4, peek: 1300 },
  { pairs: 9, misses: 3, peek: 1100 },
  { pairs: 9, misses: 2, peek: 900 },
  { pairs: 9, misses: 1, peek: 800 },
  { pairs: 9, misses: 0, peek: 700 },
];

export const boardOf = (n: number) => LADDER[Math.min(n, LADDER.length) - 1];

export const COLUMNS: Record<number, number> = { 3: 3, 4: 4, 6: 4, 8: 4, 9: 6 };

export function layout(rng: Rng, pairs: number): Picture[] {
  const kinds = rng.shuffle([...PICTURES]);
  return rng.shuffle(Array.from({ length: pairs }, (_, i) => kinds[i % kinds.length]).flatMap((p) => [p, p]));
}

export const prize = (board: number, bet: number) => bet * board;

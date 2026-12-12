import type { Rng } from "../../../../vendor/chipstack/lib/rng";
import { PICTURES, type Picture } from "../../casino/glyphs";

export const COLS = 5;
export const ROWS = 4;
export const COPIES = 6;
export const TIERS: readonly [number, number][] = [[0, 8], [4, 3], [10, 1]];

export const shuffled = (rng: Rng): Picture[] => rng.shuffle(PICTURES.flatMap((p) => Array<Picture>(COPIES).fill(p)));

export const neighbours = (a: number, b: number) => Math.abs((a % COLS) - (b % COLS)) + Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS)) === 1;

export function canClear<T extends { p: Picture }>(grid: T[], a: number, b: number) {
  return a !== b && a < grid.length && b < grid.length && neighbours(a, b) && grid[a].p === grid[b].p;
}

export function anyPair<T extends { p: Picture }>(grid: T[]) {
  for (let a = 0; a < grid.length; a++) for (const b of [a + 1, a + COLS]) if (canClear(grid, a, b)) return true;
  return false;
}

export function clear<T extends { p: Picture }>(grid: T[], deck: T[], a: number, b: number) {
  const rest = grid.filter((_, i) => i !== a && i !== b);
  const refill = deck.slice(0, COLS * ROWS - rest.length);
  return { grid: [...rest, ...refill], deck: deck.slice(refill.length), refill };
}

export const multiplier = (left: number) => TIERS.find(([most]) => left <= most)?.[1] ?? 0;

import { createRng } from "../../../../vendor/chipstack/lib/rng";
import { PICTURES, type Picture } from "../../casino/glyphs";

export const WEIGHTS: Record<Picture, number> = { saucer: 6, comet: 5, moon: 4, rocket: 3, planet: 2, crystal: 1 };
export const TRIPLE: Record<Picture, number> = { saucer: 8, comet: 12, moon: 20, rocket: 40, planet: 100, crystal: 300 };
export const PAIR = 1;
export const LINES: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [0, 0, 0],
  [2, 2, 2],
  [0, 1, 2],
  [2, 1, 0],
];

export const STRIPS: readonly Picture[][] = [0, 1, 2].map((r) => createRng(`reel-snap:${r}`).shuffle(PICTURES.flatMap((p) => Array<Picture>(WEIGHTS[p]).fill(p))));

export const at = (strip: readonly Picture[], i: number) => strip[((i % strip.length) + strip.length) % strip.length];

export const window3 = (stops: readonly number[]) => stops.map((s, r) => [at(STRIPS[r], s - 1), at(STRIPS[r], s), at(STRIPS[r], s + 1)]);

export function linePay(cells: readonly Picture[]) {
  if (cells[0] === cells[1] && cells[1] === cells[2]) return TRIPLE[cells[0]];
  return cells[0] === cells[1] ? PAIR : 0;
}

export function score(stops: readonly number[], lines: number) {
  const view = window3(stops);
  const wins = LINES.slice(0, lines)
    .map((rows, line) => ({ line, rows, pay: linePay(rows.map((row, reel) => view[reel][row])) }))
    .filter((w) => w.pay > 0);
  return { wins, gross: wins.reduce((s, w) => s + w.pay, 0) };
}

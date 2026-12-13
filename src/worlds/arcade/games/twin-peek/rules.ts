import type { Rng } from "../../casino/rng";
import type { Glyph } from "../../casino/glyphs";

export const COLS = 4;
export const PAIRS = 8;
export const PEEK_MS = 1300;
export const PEEK_CARDS = 3;
export const MISSES = 4;
export const PRIZES: readonly (readonly [most: number, pays: number])[] = [
  [1, 5],
  [2, 3],
  [3, 1],
];
export const FACES: readonly Glyph[] = ["saucer", "comet", "moon", "rocket", "planet", "crystal", "portal", "satellite"];

export const prizeFor = (misses: number, stake: number) => stake * (PRIZES.find(([most]) => misses <= most)?.[1] ?? 0);

export function layout(rng: Rng): Glyph[] {
  return rng.shuffle(FACES.flatMap((p) => [p, p]));
}

export interface Memory {
  remember: number;
  peek?: number;
}

export function playBoard(rng: Rng, mem: Memory, board = layout(rng)) {
  const known = new Map<number, Glyph>();
  const done = new Set<number>();
  let misses = 0;
  for (const i of rng.shuffle(board.map((_, k) => k)).slice(0, mem.peek ?? PEEK_CARDS)) known.set(i, board[i]);
  const see = (i: number) => {
    if (rng.next() < mem.remember) known.set(i, board[i]);
  };
  const unknown = () => board.map((_, i) => i).filter((i) => !done.has(i) && !known.has(i));
  const pairKnown = () => {
    const seen = new Map<Glyph, number>();
    for (const [i, p] of known) {
      if (done.has(i)) continue;
      if (seen.has(p)) return [seen.get(p)!, i] as const;
      seen.set(p, i);
    }
    return null;
  };
  while (done.size < board.length && misses < MISSES) {
    let a: number;
    let b: number;
    const pair = pairKnown();
    if (pair) [a, b] = pair;
    else {
      const u = unknown();
      a = u.length ? u[Math.floor(rng.next() * u.length)] : [...known.keys()].find((i) => !done.has(i))!;
      const match = [...known].find(([i, p]) => i !== a && p === board[a] && !done.has(i));
      if (match) b = match[0];
      else {
        const rest = unknown().filter((i) => i !== a);
        const pool = rest.length ? rest : board.map((_, i) => i).filter((i) => i !== a && !done.has(i));
        b = pool[Math.floor(rng.next() * pool.length)];
      }
    }
    see(a);
    see(b);
    if (board[a] === board[b]) {
      done.add(a);
      done.add(b);
    } else misses++;
  }
  return { cleared: done.size === board.length, misses };
}

export function returnOf(rng: Rng, mem: Memory, boards: number) {
  let back = 0;
  for (let i = 0; i < boards; i++) {
    const r = playBoard(rng, mem);
    back += r.cleared ? prizeFor(r.misses, 1) : 0;
  }
  return back / boards;
}

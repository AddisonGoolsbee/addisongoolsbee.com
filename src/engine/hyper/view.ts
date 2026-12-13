import { distance, identity, mul, origin, renormalize, type M3, type P3 } from "./lorentz";
import { TILE, type Cell, type Tiling } from "./tiling";

export interface Seen {
  cell: Cell;
  m: M3;
  d: number;
}

export function gather(tiling: Tiling, from: Cell, at: P3, radius: number) {
  const seen = new Map<string, Seen>();
  const start: Seen = { cell: from, m: identity(), d: distance(at, [0, 0, 1]) };
  seen.set(from.key, start);
  const queue = [start];
  const reach = radius + TILE.vertex;
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i];
    for (let e = 0; e < 4; e++) {
      const n = tiling.neighbor(s.cell, e);
      if (seen.has(n.key)) continue;
      const m = renormalize(mul(s.m, tiling.step(s.cell, e).rel));
      const d = distance(at, origin(m));
      if (d > reach) continue;
      const next = { cell: n, m, d };
      seen.set(n.key, next);
      queue.push(next);
    }
  }
  return seen;
}

import { identity, mul, origin, type M3, type P3 } from "./lorentz";
import type { Cell, Tiles } from "./tiling";

export interface Seen {
  cell: Cell;
  m: M3;
  d: number;
}

export function gather(tiling: Tiles, from: Cell, at: P3, radius: number) {
  const g = tiling.curve;
  const seen = new Map<string, Seen>();
  const start: Seen = { cell: from, m: identity(), d: g.distance(at, [0, 0, 1]) };
  seen.set(from.key, start);
  const queue = [start];
  const reach = radius + tiling.vertex;
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i];
    for (let e = 0; e < 4; e++) {
      const n = tiling.neighbor(s.cell, e);
      if (seen.has(n.key)) continue;
      const m = g.renormalize(mul(s.m, tiling.step(s.cell, e).rel));
      const d = g.distance(at, origin(m));
      if (d > reach) continue;
      const next = { cell: n, m, d };
      seen.set(n.key, next);
      queue.push(next);
    }
  }
  return seen;
}

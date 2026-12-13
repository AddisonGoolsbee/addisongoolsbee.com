import { HYPERBOLIC, type Curve } from "./curve";
import { boost, identity, mul, origin, renormalize, type M3 } from "./lorentz";
import { PHI, z, zcolumn, zkey, zless, zmmul, type ZM } from "./zphi";

export const SIDES = 4;
export const AT_VERTEX = 5;

export const TILE = {
  mid: Math.acosh(Math.cos(Math.PI / AT_VERTEX) / Math.sin(Math.PI / SIDES)),
  vertex: Math.acosh(1 / (Math.tan(Math.PI / SIDES) * Math.tan(Math.PI / AT_VERTEX))),
  halfEdge: Math.acosh(Math.cos(Math.PI / SIDES) / Math.sin(Math.PI / AT_VERTEX)),
  area: (SIDES - 2) * Math.PI - (SIDES * 2 * Math.PI) / AT_VERTEX,
};

export const KLEIN = { mid: Math.tanh(TILE.mid), vertex: Math.tanh(TILE.vertex) };

const QUARTER: M3 = new Float64Array([0, -1, 0, 1, 0, 0, 0, 0, 1]);

export const turn = (k: number) => {
  let m = identity();
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) m = mul(m, QUARTER);
  return m;
};

export const HALF = mul(boost(2 * TILE.mid, 0), new Float64Array([-1, 0, 0, 0, -1, 0, 0, 0, 1]));

const ZQUARTER: ZM = [z(0), z(-1), z(0), z(1), z(0), z(0), z(0), z(0), z(1)];
const ZHALF: ZM = [z(0, -1), z(0), z(1), z(0), z(-1), z(0), z(0, -1), z(0), z(0, 1)];
const ZONE: ZM = [z(1), z(0), z(0), z(0), z(1), z(0), z(0), z(0), z(1)];

export const EXACT = { quarter: ZQUARTER, half: ZHALF, scale: 1 / Math.sqrt(PHI) };

function zturn(m: ZM): ZM {
  return [m[1], [-m[0][0], -m[0][1]], m[2], m[4], [-m[3][0], -m[3][1]], m[5], m[7], [-m[6][0], -m[6][1]], m[8]];
}

const REL: M3[] = [];
for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) REL.push(mul(mul(turn(k), HALF), turn(j)));

export const relative = (edge: number, spin: number) => REL[edge * 4 + spin];

export interface Cell {
  key: string;
  m?: ZM;
  next: (Cell | undefined)[];
  spin: number[];
  pins: number;
}

function canonical(m: ZM) {
  let best = m;
  let spin = 0;
  let cur = m;
  let bestCol = zcolumn(m, 0);
  for (let j = 1; j < 4; j++) {
    cur = zturn(cur);
    const col = zcolumn(cur, 0);
    if (zless(col, bestCol)) {
      best = cur;
      bestCol = col;
      spin = j;
    }
  }
  return { m: best, spin };
}

export interface Tiles {
  readonly root: Cell;
  readonly cells: Map<string, Cell>;
  readonly curve: Curve;
  readonly mid: number;
  readonly vertex: number;
  neighbor(cell: Cell, edge: number): Cell;
  step(cell: Cell, edge: number): { cell: Cell; rel: M3 };
  locate(pose: M3, cell: Cell): Cell;
  prune(keep: Set<Cell>, limit: number): void;
}

export function locateIn(tiles: Tiles, pose: M3, cell: Cell) {
  const g = tiles.curve;
  for (let guard = 0; guard < 64; guard++) {
    const p = origin(pose);
    let best = -1;
    let bestD = g.dot(p, [0, 0, 1]);
    for (let e = 0; e < 4; e++) {
      const d = g.dot(p, origin(tiles.step(cell, e).rel));
      if (d > bestD + 1e-12) {
        bestD = d;
        best = e;
      }
    }
    if (best < 0) break;
    const s = tiles.step(cell, best);
    mul(g.invert(s.rel), pose, pose);
    g.renormalize(pose);
    cell = s.cell;
  }
  return cell;
}

export class Tiling implements Tiles {
  readonly cells = new Map<string, Cell>();
  readonly root: Cell;
  readonly curve = HYPERBOLIC;
  readonly mid = TILE.mid;
  readonly vertex = TILE.vertex;

  constructor() {
    this.root = this.intern(canonical(ZONE).m);
  }

  private intern(m: ZM) {
    const key = zkey(zcolumn(m, 2));
    let cell = this.cells.get(key);
    if (!cell) {
      cell = { key, m, next: [undefined, undefined, undefined, undefined], spin: [0, 0, 0, 0], pins: 0 };
      this.cells.set(key, cell);
    }
    return cell;
  }

  neighbor(cell: Cell, edge: number) {
    const known = cell.next[edge];
    if (known) return known;
    let m = cell.m!;
    for (let i = 0; i < edge; i++) m = zturn(m);
    const c = canonical(zmmul(m, ZHALF));
    const n = this.intern(c.m);
    cell.next[edge] = n;
    cell.spin[edge] = c.spin;
    const back = (4 - c.spin) % 4;
    n.next[back] = cell;
    n.spin[back] = (4 - edge) % 4;
    return n;
  }

  step(cell: Cell, edge: number) {
    const n = this.neighbor(cell, edge);
    return { cell: n, rel: relative(edge, cell.spin[edge]) };
  }

  walk(path: number[], from = this.root) {
    let cell = from;
    const m = identity();
    for (const e of path) {
      const s = this.step(cell, e);
      mul(m, s.rel, m);
      renormalize(m);
      cell = s.cell;
    }
    return { cell, m };
  }

  locate(pose: M3, cell: Cell) {
    return locateIn(this, pose, cell);
  }

  prune(keep: Set<Cell>, limit: number) {
    if (this.cells.size <= limit) return;
    for (const [key, cell] of this.cells) {
      if (keep.has(cell) || cell.pins > 0 || cell === this.root) continue;
      this.cells.delete(key);
      for (let e = 0; e < 4; e++) {
        const n = cell.next[e];
        if (!n) continue;
        const i = n.next.indexOf(cell);
        if (i >= 0) n.next[i] = undefined;
      }
    }
  }
}

export const edgeAngle = (edge: number) => (edge * Math.PI) / 2;
export const vertexAngle = (corner: number) => (corner * Math.PI) / 2 + Math.PI / 4;

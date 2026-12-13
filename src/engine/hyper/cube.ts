import { SPHERICAL } from "./curve";
import { mul, origin, type M3 } from "./lorentz";
import { boost, dot, invert, renormalize } from "./sphere";
import { locateIn, turn, type Cell, type Tiles } from "./tiling";

export const CUBE = {
  mid: Math.PI / 4,
  vertex: Math.acos(1 / Math.sqrt(3)),
  halfEdge: Math.acos(Math.sqrt(2 / 3)),
};

export const CUBE_HALF = mul(boost(2 * CUBE.mid, 0), new Float64Array([-1, 0, 0, 0, -1, 0, 0, 0, 1]));

export class CubeTiling implements Tiles {
  readonly cells = new Map<string, Cell>();
  readonly root: Cell;
  readonly curve = SPHERICAL;
  readonly mid = CUBE.mid;
  readonly vertex = CUBE.vertex;
  readonly frames = new Map<Cell, M3>();
  private rel = new Map<Cell, M3[]>();

  constructor() {
    const made: { cell: Cell; m: M3 }[] = [];
    const find = (m: M3) => made.find((x) => dot(origin(x.m), origin(m)) > 0.999);
    const add = (m: M3) => {
      const cell: Cell = { key: `s${made.length}`, next: [undefined, undefined, undefined, undefined], spin: [0, 0, 0, 0], pins: 0 };
      made.push({ cell, m });
      this.cells.set(cell.key, cell);
      this.frames.set(cell, m);
      return cell;
    };
    this.root = add(new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]));
    for (let i = 0; i < made.length; i++) {
      const { cell, m } = made[i];
      const rels: M3[] = [];
      for (let e = 0; e < 4; e++) {
        const t = renormalize(mul(mul(m, turn(e)), CUBE_HALF));
        const n = find(t) ?? { cell: add(t), m: t };
        const rel = renormalize(mul(invert(m), n.m));
        let spin = 0;
        for (let j = 0; j < 4; j++) {
          const guess = mul(mul(turn(e), CUBE_HALF), turn(j));
          if (guess.every((v, k) => Math.abs(v - rel[k]) < 1e-9)) spin = j;
        }
        cell.next[e] = n.cell;
        cell.spin[e] = spin;
        rels.push(rel);
      }
      this.rel.set(cell, rels);
    }
  }

  neighbor(cell: Cell, edge: number) {
    return cell.next[edge]!;
  }

  step(cell: Cell, edge: number) {
    return { cell: cell.next[edge]!, rel: this.rel.get(cell)![edge] };
  }

  locate(pose: M3, cell: Cell) {
    return locateIn(this, pose, cell);
  }

  prune() {}
}

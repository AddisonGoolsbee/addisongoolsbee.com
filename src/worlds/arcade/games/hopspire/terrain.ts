export type Material = "rock" | "ice" | "drum";
export type Point = readonly [number, number];

export interface Shape {
  points: Point[];
  mat: Material;
}

export interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  nx: number;
  ny: number;
  mat: Material;
}

export interface Hit {
  t: number;
  seg: Seg;
}

export interface Push {
  depth: number;
  nx: number;
  ny: number;
  mat: Material;
}

const CELL = 2;
const key = (ix: number, iy: number) => (ix + 2048) * 4096 + (iy + 2048);

export const area = (points: readonly Point[]) => {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    s += ax * by - bx * ay;
  }
  return s / 2;
};

export const outward = (points: readonly Point[]) => (area(points) < 0 ? [...points].reverse() : [...points]);

export function cross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) {
  const det = (bx - ax) * (dy - cy) - (dx - cx) * (by - ay);
  if (det === 0) return -1;
  const lambda = ((dy - cy) * (dx - ax) + (cx - dx) * (dy - ay)) / det;
  const gamma = ((ay - by) * (dx - ax) + (bx - ax) * (dy - ay)) / det;
  return lambda >= 0 && lambda <= 1 && gamma >= 0 && gamma <= 1 ? lambda : -1;
}

export class Terrain {
  readonly segs: Seg[] = [];
  readonly shapes: Shape[];
  private grid = new Map<number, number[]>();
  private stamp: Uint32Array;
  private tick = 0;
  private found: number[] = [];

  constructor(shapes: Shape[]) {
    this.shapes = shapes.map((s) => ({ ...s, points: outward(s.points) }));
    for (const shape of this.shapes) {
      const p = shape.points;
      for (let i = 0; i < p.length; i++) {
        const [ax, ay] = p[i];
        const [bx, by] = p[(i + 1) % p.length];
        const len = Math.hypot(bx - ax, by - ay);
        if (len === 0) continue;
        this.add({ ax, ay, bx, by, nx: (by - ay) / len, ny: -(bx - ax) / len, mat: shape.mat });
      }
    }
    this.stamp = new Uint32Array(this.segs.length);
  }

  private add(seg: Seg) {
    const id = this.segs.push(seg) - 1;
    const x0 = Math.floor(Math.min(seg.ax, seg.bx) / CELL);
    const x1 = Math.floor(Math.max(seg.ax, seg.bx) / CELL);
    const y0 = Math.floor(Math.min(seg.ay, seg.by) / CELL);
    const y1 = Math.floor(Math.max(seg.ay, seg.by) / CELL);
    for (let ix = x0; ix <= x1; ix++)
      for (let iy = y0; iy <= y1; iy++) {
        const k = key(ix, iy);
        const cell = this.grid.get(k);
        if (cell) cell.push(id);
        else this.grid.set(k, [id]);
      }
  }

  near(x0: number, y0: number, x1: number, y1: number) {
    this.tick++;
    const out = this.found;
    out.length = 0;
    const cx0 = Math.floor(Math.min(x0, x1) / CELL);
    const cx1 = Math.floor(Math.max(x0, x1) / CELL);
    const cy0 = Math.floor(Math.min(y0, y1) / CELL);
    const cy1 = Math.floor(Math.max(y0, y1) / CELL);
    for (let ix = cx0; ix <= cx1; ix++)
      for (let iy = cy0; iy <= cy1; iy++) {
        const cell = this.grid.get(key(ix, iy));
        if (!cell) continue;
        for (const id of cell)
          if (this.stamp[id] !== this.tick) {
            this.stamp[id] = this.tick;
            out.push(id);
          }
      }
    return out;
  }

  sweep(x0: number, y0: number, x1: number, y1: number): Hit | null {
    const dx = x1 - x0;
    const dy = y1 - y0;
    let best: Hit | null = null;
    for (const id of this.near(Math.min(x0, x1) - 0.01, Math.min(y0, y1) - 0.01, Math.max(x0, x1) + 0.01, Math.max(y0, y1) + 0.01)) {
      const s = this.segs[id];
      if (dx * s.nx + dy * s.ny >= 0) continue;
      const t = cross(x0, y0, x1, y1, s.ax, s.ay, s.bx, s.by);
      if (t >= 0 && (!best || t < best.t)) best = { t, seg: s };
    }
    return best;
  }

  push(cx: number, cy: number, r: number): Push | null {
    let best: Push | null = null;
    for (const id of this.near(cx - r, cy - r, cx + r, cy + r)) {
      const s = this.segs[id];
      const ex = s.bx - s.ax;
      const ey = s.by - s.ay;
      const k = Math.max(0, Math.min(1, ((cx - s.ax) * ex + (cy - s.ay) * ey) / (ex * ex + ey * ey)));
      const px = s.ax + ex * k;
      const py = s.ay + ey * k;
      const side = (cx - s.ax) * s.nx + (cy - s.ay) * s.ny;
      if (side < -r) continue;
      const d = Math.hypot(cx - px, cy - py);
      if (d >= r) continue;
      const inside = side < 0 && k > 0 && k < 1;
      const depth = inside ? r - side : r - d;
      if (best && depth <= best.depth) continue;
      const nx = inside || d < 1e-9 ? s.nx : (cx - px) / d;
      const ny = inside || d < 1e-9 ? s.ny : (cy - py) / d;
      best = { depth, nx, ny, mat: s.mat };
    }
    return best;
  }

  ground(x: number, y: number, down: number) {
    let top = -Infinity;
    for (const id of this.near(x, y - down, x, y)) {
      const s = this.segs[id];
      if (s.ny <= 0) continue;
      const t = cross(x, y, x, y - down, s.ax, s.ay, s.bx, s.by);
      if (t >= 0) top = Math.max(top, y - down * t);
    }
    return top;
  }
}

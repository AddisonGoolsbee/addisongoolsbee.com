export interface Mask {
  cols: number;
  rows: number;
  cell: number;
  covered: Uint8Array;
}

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const RING = 12;
const SEEN = 9;

export function emptyMask(w: number, h: number, cell: number): Mask {
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  return { cols, rows, cell, covered: new Uint8Array(cols * rows) };
}

export function coverRect(mask: Mask, r: { left: number; top: number; right: number; bottom: number }) {
  const { cols, rows, cell, covered } = mask;
  const c0 = Math.max(0, Math.floor(r.left / cell));
  const c1 = Math.min(cols - 1, Math.floor(r.right / cell));
  const r0 = Math.max(0, Math.floor(r.top / cell));
  const r1 = Math.min(rows - 1, Math.floor(r.bottom / cell));
  for (let y = r0; y <= r1; y++) covered.fill(1, y * cols + c0, y * cols + c1 + 1);
}

export function isCovered(mask: Mask, x: number, y: number) {
  const c = Math.floor(x / mask.cell);
  const r = Math.floor(y / mask.cell);
  if (c < 0 || r < 0 || c >= mask.cols || r >= mask.rows) return false;
  return mask.covered[r * mask.cols + c] === 1;
}

function seen(mask: Mask, x: number, y: number, radius: number) {
  if (isCovered(mask, x, y)) return false;
  let clear = 0;
  for (let i = 0; i < RING; i++) {
    const a = (i / RING) * Math.PI * 2;
    if (!isCovered(mask, x + Math.cos(a) * radius * 0.7, y + Math.sin(a) * radius * 0.7)) clear++;
  }
  return clear >= SEEN;
}

export function nearestSeen(mask: Mask, x: number, y: number, radius: number, box: Box) {
  if (seen(mask, x, y, radius) && x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY) return { x, y };
  const { cols, rows, cell, covered } = mask;
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let r = 0; r < rows; r++) {
    const py = (r + 0.5) * cell;
    if (py < box.minY || py > box.maxY) continue;
    const dy = (py - y) ** 2;
    if (dy >= bestD) continue;
    for (let c = 0; c < cols; c++) {
      if (covered[r * cols + c]) continue;
      const px = (c + 0.5) * cell;
      if (px < box.minX || px > box.maxX) continue;
      const d = dy + (px - x) ** 2;
      if (d < bestD && seen(mask, px, py, radius)) {
        best = { x: px, y: py };
        bestD = d;
      }
    }
  }
  return best;
}

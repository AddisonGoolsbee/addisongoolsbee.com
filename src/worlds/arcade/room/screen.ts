export type Point = readonly [number, number];
export type Quad = readonly [Point, Point, Point, Point];

export const ASPECT = 4 / 3;

export function quadMatrix(w: number, h: number, q: Quad) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const k = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + k * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + k * y3;
  return [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
}

export function apply(m: number[], x: number, y: number): Point {
  const w = m[3] * x + m[7] * y + m[15];
  return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w];
}

export const cssMatrix = (m: number[]) => `matrix3d(${m.map((v) => +v.toFixed(6)).join(",")})`;

const HEADER = { top: 64, side: 140 };

export function screenSize(view: { width: number; height: number }) {
  const portrait = view.width / view.height < 1;
  const fill = Math.min(0.92, Math.max(0.56, 0.92 - ((view.height - 450) / 450) * 0.36));
  let width = portrait ? view.width * 0.94 : Math.min(view.width * 0.94, view.height * fill * ASPECT);
  if (!portrait && (view.height - width / ASPECT) / 2 < HEADER.top) width = Math.min(width, view.width - 2 * HEADER.side);
  return { width: Math.round(width), height: Math.round(width / ASPECT) };
}

export const headerBeside = (view: { width: number; height: number }) => (view.height - screenSize(view).height) / 2 < HEADER.top;

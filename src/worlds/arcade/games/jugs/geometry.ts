export interface Vec {
  x: number;
  y: number;
}

export type Poly = Vec[];

export const UNITS_PER_CM = 2;

export const JUG = {
  halfWidth: 27,
  bottom: 49,
  shoulder: -12,
  neck: -32,
  neckHalf: 9,
  capTop: -49,
  capHalf: 11,
  capBottom: -40,
  footRadius: 8,
};

export const PLINTH = { left: -86, right: 86, top: 0, bottom: 120 };

export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;

export const rotate = (v: Vec, angle: number): Vec => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
};

function quad(a: Vec, c: Vec, b: Vec, steps: number): Poly {
  const out: Poly = [];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y });
  }
  return out;
}

function arc(cx: number, cy: number, r: number, from: number, to: number, steps: number): Poly {
  const out: Poly = [];
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

function shoulderSide(sign: number, inset: number): Poly {
  const w = JUG.halfWidth - inset;
  const n = JUG.neckHalf + 2 - inset;
  return quad({ x: sign * w, y: JUG.shoulder }, { x: sign * w, y: JUG.neck + 4 }, { x: sign * n, y: JUG.neck + inset * 0.5 }, 6);
}

export function jugOutline(inset = 0): Poly {
  const w = JUG.halfWidth - inset;
  const r = JUG.footRadius;
  const b = JUG.bottom - inset;
  const nh = JUG.neckHalf - inset;
  const ne = JUG.neckHalf + 2 - inset;
  const ny = JUG.neck + inset * 0.5;
  const top: Poly = inset
    ? [
        { x: -nh, y: JUG.capBottom + inset },
        { x: nh, y: JUG.capBottom + inset },
      ]
    : [
        { x: -nh, y: JUG.capBottom },
        { x: -JUG.capHalf, y: JUG.capBottom },
        { x: -JUG.capHalf, y: JUG.capTop + 2 },
        { x: -JUG.capHalf + 2, y: JUG.capTop },
        { x: JUG.capHalf - 2, y: JUG.capTop },
        { x: JUG.capHalf, y: JUG.capTop + 2 },
        { x: JUG.capHalf, y: JUG.capBottom },
        { x: nh, y: JUG.capBottom },
      ];
  return [
    { x: -w, y: JUG.shoulder },
    ...shoulderSide(-1, inset),
    { x: -ne, y: ny },
    { x: -nh, y: JUG.neck - 2 },
    ...top,
    { x: nh, y: JUG.neck - 2 },
    { x: ne, y: ny },
    ...shoulderSide(1, inset).reverse(),
    { x: w, y: JUG.shoulder },
    ...arc(w - r, b - r, r, 0, Math.PI / 2, 4),
    ...arc(-w + r, b - r, r, Math.PI / 2, Math.PI, 4),
  ];
}

export function polygonArea(poly: Poly): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function polygonCentroid(poly: Poly): Vec {
  let sum = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const cross = a.x * b.y - b.x * a.y;
    sum += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  return sum === 0 ? { x: 0, y: 0 } : { x: cx / (3 * sum), y: cy / (3 * sum) };
}

export function clipHalfPlane(poly: Poly, n: Vec, d: number): Poly {
  const out: Poly = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = dot(a, n) - d;
    const db = dot(b, n) - d;
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

export function convexParts(): Poly[] {
  const w = JUG.halfWidth;
  const r = JUG.footRadius;
  const barrel: Poly = [
    { x: -w, y: JUG.shoulder },
    { x: w, y: JUG.shoulder },
    ...arc(w - r, JUG.bottom - r, r, 0, Math.PI / 2, 3),
    ...arc(-w + r, JUG.bottom - r, r, Math.PI / 2, Math.PI, 3),
  ];
  const shoulder: Poly = [
    { x: -w, y: JUG.shoulder },
    ...shoulderSide(-1, 0),
    { x: -(JUG.neckHalf + 2), y: JUG.neck },
    { x: JUG.neckHalf + 2, y: JUG.neck },
    ...shoulderSide(1, 0).reverse(),
    { x: w, y: JUG.shoulder },
  ];
  const cap: Poly = [
    { x: -JUG.capHalf, y: JUG.capTop },
    { x: JUG.capHalf, y: JUG.capTop },
    { x: JUG.capHalf, y: JUG.neck },
    { x: -JUG.capHalf, y: JUG.neck },
  ];
  return [barrel, shoulder, cap];
}

export const JUG_COM: Vec = (() => {
  let area = 0;
  let x = 0;
  let y = 0;
  for (const part of convexParts()) {
    const a = polygonArea(part);
    const c = polygonCentroid(part);
    area += a;
    x += c.x * a;
    y += c.y * a;
  }
  return { x: x / area, y: y / area };
})();

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Span {
  start: number;
  end: number;
  text: string;
}

export function wordSpans(text: string): Span[] {
  const spans: Span[] = [];
  for (const match of text.matchAll(/\S+/g)) {
    spans.push({ start: match.index!, end: match.index! + match[0].length, text: match[0] });
  }
  return spans;
}

export function lineBoxes(rects: Box[]): Box[] {
  const lines: Box[] = [];
  for (const r of rects) {
    if (r.width < 0.5 || r.height < 0.5) continue;
    const line = lines.find((l) => {
      const overlap = Math.min(l.top + l.height, r.top + r.height) - Math.max(l.top, r.top);
      return overlap > Math.min(l.height, r.height) * 0.5;
    });
    if (!line) {
      lines.push({ ...r });
      continue;
    }
    const right = Math.max(line.left + line.width, r.left + r.width);
    const bottom = Math.max(line.top + line.height, r.top + r.height);
    line.left = Math.min(line.left, r.left);
    line.top = Math.min(line.top, r.top);
    line.width = right - line.left;
    line.height = bottom - line.top;
  }
  return lines.sort((a, b) => a.top - b.top || a.left - b.left);
}

export function visibleFraction(box: Box, clip: Box) {
  const w = Math.min(box.left + box.width, clip.left + clip.width) - Math.max(box.left, clip.left);
  const h = Math.min(box.top + box.height, clip.top + clip.height) - Math.max(box.top, clip.top);
  if (w <= 0 || h <= 0 || box.width <= 0 || box.height <= 0) return 0;
  return (w * h) / (box.width * box.height);
}

export function occurrenceKeys(names: string[]) {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const k = seen.get(name) ?? 0;
    seen.set(name, k + 1);
    return `${name}#${k}`;
  });
}

export interface CordSpot {
  x: number;
  length: number;
}

export function placeCord(logo: Box, nav: Box, card: Box): CordSpot {
  const lo = logo.left + logo.width + 44;
  const hi = nav.left - 44;
  const want = card.left + card.width * 0.45;
  const x = lo <= hi ? Math.min(Math.max(want, lo), hi) : (logo.left + logo.width + nav.left) / 2;
  const length = Math.min(Math.max(card.top - 52, 34), 118);
  return { x: Math.round(x), length: Math.round(length) };
}

export type PieceKind = "card" | "top" | "word" | "solid";

export interface Release {
  kind: PieceKind;
  box: Box;
}

export interface FallPlan {
  shiver: number;
  firstPin: number;
  secondPin: number;
  delays: number[];
}

export function planFall(pieces: Release[], card: Box, random: () => number): FallPlan {
  const shiver = 260;
  const firstPin = shiver + 60;
  const secondPin = firstPin + 620;
  const hang = secondPin + 480;
  const bottom = card.top + card.height;
  const delays = pieces.map((p) => {
    if (p.kind === "card") return firstPin;
    if (p.kind === "top") return shiver + random() * 160;
    const rise = (bottom - (p.box.top + p.box.height / 2)) / Math.max(card.height, 1);
    return hang + Math.min(Math.max(rise, 0), 1) * 620 + random() * 320;
  });
  return { shiver, firstPin, secondPin, delays };
}

export function riseDelays(kinds: PieceKind[]) {
  const words = kinds.filter((k) => k === "word" || k === "solid").length;
  let shard = 0;
  let word = 0;
  return kinds.map((k) => {
    if (k === "card") return shard++ * 24;
    if (k === "top") return 120;
    return 240 + (words > 1 ? (word++ / (words - 1)) * 560 : 0);
  });
}

export type Point = [number, number];
export type Poly = Point[];

export function area(p: Poly) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

export function centroid(p: Poly): Point {
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % p.length];
    const f = x0 * y1 - x1 * y0;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  const a = area(p) * 6;
  return [cx / a, cy / a];
}

export function split(p: Poly, at: Point, angle: number): [Poly, Poly] {
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const side = ([x, y]: Point) => (x - at[0]) * nx + (y - at[1]) * ny;
  const a: Poly = [];
  const b: Poly = [];
  for (let i = 0; i < p.length; i++) {
    const u = p[i];
    const v = p[(i + 1) % p.length];
    const su = side(u);
    const sv = side(v);
    if (su >= 0) a.push(u);
    if (su <= 0) b.push(u);
    if ((su > 0 && sv < 0) || (su < 0 && sv > 0)) {
      const t = su / (su - sv);
      const cut: Point = [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
      a.push(cut);
      b.push(cut);
    }
  }
  return [a, b];
}

export function shatter(w: number, h: number, count: number, random: () => number): Poly[] {
  const polys: Poly[] = [
    [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ],
  ];
  while (polys.length < count) {
    polys.sort((p, q) => Math.abs(area(q)) - Math.abs(area(p)));
    const p = polys.shift()!;
    const xs = p.map((v) => v[0]);
    const ys = p.map((v) => v[1]);
    const wide = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys);
    const angle = (wide ? Math.PI / 2 : 0) + (random() - 0.5) * 1.1;
    polys.push(...split(p, centroid(p), angle));
  }
  return polys;
}

export const shardCount = (w: number, h: number) => Math.min(22, Math.max(8, Math.round((w * h) / 14000)));

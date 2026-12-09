export type Rect = { x: number; y: number; w: number; h: number };

export type LayerKind = "none" | "stars" | "gauze" | "drop" | "cutout" | "header" | "flat";

export type LayerFacts = {
  canvas: boolean;
  painted: Rect | null;
  pieces: number;
  images: number;
  buttons: number;
  testid?: string;
  alt?: string;
  card: boolean;
};

export const area = (r: Rect) => Math.max(0, r.w) * Math.max(0, r.h);

export function union(rects: Rect[]): Rect | null {
  if (!rects.length) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function clip(r: Rect, width: number, height: number): Rect {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  return { x, y, w: Math.max(0, Math.min(width, r.x + r.w) - x), h: Math.max(0, Math.min(height, r.y + r.h) - y) };
}

export function classifyLayer(facts: LayerFacts, width: number, height: number): LayerKind {
  if (!facts.painted) return "none";
  const r = clip(facts.painted, width, height);
  if (Math.min(r.w, r.h) < 12 || area(r) < width * height * 0.003) return "none";
  if (area(r) >= width * height * 0.7) {
    if (facts.canvas) return "gauze";
    return facts.pieces >= 30 ? "stars" : "drop";
  }
  if (r.h < height * 0.16 && r.y < height * 0.2) return "header";
  if (facts.images > 0) return "cutout";
  return "flat";
}

export const showsBackface = (kind: LayerKind) => kind === "gauze" || kind === "drop" || kind === "flat";

export function layerLabel(kind: LayerKind, facts: LayerFacts) {
  switch (kind) {
    case "stars":
      return `STARS, ${facts.pieces} OF`;
    case "gauze":
      return facts.testid === "particles" ? "DUST, DRIFTING" : "GAUZE";
    case "drop":
      return "DROP";
    case "cutout":
      return `${(facts.alt || "CUTOUT").toUpperCase()}, HANDLE WITH CARE`;
    case "header":
      return facts.buttons >= 2 ? "NAV" : "HEADER";
    case "flat":
      return facts.card ? "CARD, MOONLIT" : "FLAT";
    case "none":
      return "";
  }
}

export type PaintOrder = { paintZ: number; visible: boolean };

export function assignDepths(order: PaintOrder[], depth: number): number[] {
  const ranked = order.map((o, i) => ({ ...o, i })).sort((a, b) => a.paintZ - b.paintZ || a.i - b.i);
  const slots = ranked.filter((r) => r.visible).length;
  const out = new Array<number>(order.length).fill(0);
  let slot = 0;
  for (const r of ranked) {
    if (r.visible) slot++;
    out[r.i] = slots ? Math.round((depth * slot) / slots) : 0;
  }
  return out;
}

export const humanize = (id: string) => id.replace(/[-_]+/g, " ").trim().toUpperCase();

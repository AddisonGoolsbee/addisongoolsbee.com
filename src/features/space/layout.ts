import { HOME_HEAD, type Head } from "../portrait/head";

export interface Home {
  x: number;
  y: number;
  r: number;
}

export type PlanetId = "moon" | "ring" | "berry";

export function portraitBox(w: number, h: number, size = 1) {
  const wide = w >= 640;
  const frameW = ((w * 5) / 6) * size;
  const frameH = h * 0.9 * size;
  const height = Math.min(frameW * (wide ? 1 : 5 / 6) * PORTRAIT_ASPECT, frameH);
  const width = height / PORTRAIT_ASPECT;
  const left = (wide ? portraitX(w, h) : w / 2) - width / 2;
  const top = h + FRAME_DROP - height;
  return { left, top, width, height };
}

export function layout(w: number, h: number, party: boolean, size = 1, plant = false): Record<PlanetId, Home> {
  const m = Math.min(w, h) * size;
  const face = portraitBox(w, h, size);
  const moon = moonHome(w, h, face, HOME_HEAD, plant);
  if (w < 640) {
    return party
      ? { moon, ring: { x: w * 0.72, y: h * 0.2, r: m * 0.075 }, berry: { x: w * 0.22, y: h * 0.33, r: m * 0.05 } }
      : { moon, ring: { x: w * 0.93, y: h * 0.86, r: m * 0.06 }, berry: { x: w * 0.1, y: h * 0.77, r: m * 0.055 } };
  }
  const card = cardSpan(w, h);
  return {
    moon,
    ring: party ? { x: w * 0.13, y: h * 0.3, r: m * 0.048 } : { x: card.right - w * 0.1, y: h * 0.92, r: m * 0.048 },
    berry: w - card.right > m * 0.5 ? { x: (card.right + w) / 2, y: h * 0.22, r: m * 0.048 } : { x: card.left + h * 0.27, y: h * 0.935, r: m * 0.048 },
  };
}

export const PORTRAIT_ASPECT = 2233 / 2598;
const EAR = 0.2;
const FRAME_DROP = 4;
const FILL = 0.82;

export const portraitX = (w: number, h: number) => Math.min(w * 0.22, h * 0.36);

export const earX = (w: number, h: number) => portraitX(w, h) + EAR * Math.min((w * 5) / 6, (h * 0.9) / PORTRAIT_ASPECT);

export function cardSpan(w: number, h: number) {
  const ear = earX(w, h);
  const gap = w - ear;
  const width = Math.min(w >= 1536 && h >= 1000 ? 864 : 768, gap * FILL);
  const left = ear + (gap - width) / 2;
  return { left, right: left + width };
}

export const MOON = { frame: 3.4, body: 0.8, orbit: 1.45, moonlet: 0.17, lean: 0.42, sway: [0.06, 0.04] } as const;
const MOON_SIZE = 0.056;
const MOON_RIM = 1.04;
const MOONLET_RIM = 1.125;
const OUTLINE = 3;
export const MOON_CLEAR = 8;
const TOP_RIGHT = 45;
const ANGLES = Array.from({ length: 181 }, (_, k) => k).sort((a, b) => Math.abs(a - TOP_RIGHT) - Math.abs(b - TOP_RIGHT));
const PHONE_CARD = { inset: 24, top: 75, above: 10 };
const CARD_TALL = 0.75;
const PLANT_STRIP = 190;

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface MoonShape {
  x: number;
  y: number;
  body: number;
  orbit: [number, number, number, number];
  moonlet: number;
}

export function moonShape({ x, y, r }: Home): MoonShape {
  const half = (r * MOON.frame) / 2;
  const reach = MOON.orbit * MOON.body * r;
  const dx = Math.cos(MOON.lean) * reach;
  const dy = Math.sin(MOON.lean) * reach;
  return {
    x,
    y,
    body: MOON.body * r * MOON_RIM + OUTLINE,
    orbit: [x - dx, y + dy, x + dx, y - dy],
    moonlet: MOON.moonlet * MOON.body * r * MOONLET_RIM + OUTLINE + Math.hypot(...MOON.sway) * half,
  };
}

export function headCircle(face: { left: number; top: number; width: number; height: number }, head: Head) {
  const r = (head.width * face.width) / 2;
  return { x: face.left + head.cx * face.width, y: face.top + head.top * face.height + r, r };
}

export function cardBox(w: number, h: number, face: { height: number }): Box {
  if (w < 640) return { left: PHONE_CARD.inset, right: w - PHONE_CARD.inset, top: PHONE_CARD.top, bottom: h - face.height - PHONE_CARD.above };
  return { ...cardSpan(w, h), top: (h * (1 - CARD_TALL)) / 2, bottom: (h * (1 + CARD_TALL)) / 2 };
}

const toSegment = (px: number, py: number, [ax, ay, bx, by]: MoonShape["orbit"]) => {
  const vx = bx - ax;
  const vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - ax - t * vx, py - ay - t * vy);
};

export function circleClearance(s: MoonShape, c: { x: number; y: number; r: number }) {
  return Math.min(Math.hypot(s.x - c.x, s.y - c.y) - c.r - s.body, toSegment(c.x, c.y, s.orbit) - c.r - s.moonlet);
}

const toBox = (x: number, y: number, b: Box) => {
  const dx = Math.max(b.left - x, 0, x - b.right);
  const dy = Math.max(b.top - y, 0, y - b.bottom);
  return dx || dy ? Math.hypot(dx, dy) : -Math.min(x - b.left, b.right - x, y - b.top, b.bottom - y);
};

export function boxClearance(s: MoonShape, b: Box) {
  const [ax, ay, bx, by] = s.orbit;
  let near = toBox(s.x, s.y, b) - s.body;
  for (let k = 0; k <= 32; k++) near = Math.min(near, toBox(ax + ((bx - ax) * k) / 32, ay + ((by - ay) * k) / 32, b) - s.moonlet);
  return near;
}

export function screenClearance(s: MoonShape, w: number, h: number) {
  const [ax, ay, bx, by] = s.orbit;
  const edge = (x: number, y: number, r: number) => Math.min(x - r, w - x - r, y - r, h - y - r);
  return Math.min(edge(s.x, s.y, s.body), edge(ax, ay, s.moonlet), edge(bx, by, s.moonlet));
}

export const plantBox = (w: number, h: number): Box => ({ left: w - PLANT_STRIP, top: 0, right: w, bottom: h });

function moonHome(w: number, h: number, face: ReturnType<typeof portraitBox>, head: Head, plant: boolean): Home {
  const r = face.width * MOON_SIZE;
  const skull = headCircle(face, head);
  const blocks = plant ? [cardBox(w, h, face), plantBox(w, h)] : [cardBox(w, h, face)];
  const at = (deg: number) => {
    const ux = Math.cos((deg * Math.PI) / 180);
    const uy = -Math.sin((deg * Math.PI) / 180);
    const spot = (d: number) => ({ x: skull.x + ux * d, y: skull.y + uy * d, r });
    let lo = skull.r;
    let hi = skull.r + 8 * r + MOON_CLEAR;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (circleClearance(moonShape(spot(mid)), skull) < MOON_CLEAR) lo = mid;
      else hi = mid;
    }
    const home = spot(hi);
    const shape = moonShape(home);
    return { home, fit: Math.min(...blocks.map((b) => boxClearance(shape, b)), screenClearance(shape, w, h), MOON_CLEAR) };
  };
  return ANGLES.map(at).reduce((best, next) => (next.fit > best.fit ? next : best)).home;
}

import { HOME_HEAD, type Head } from "../portrait/head";
import type { Box, PlantRoom } from "../plant/bounds";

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

export function layout(w: number, h: number, party: boolean, size = 1, room: PlantRoom | null = null): Record<PlanetId, Home> {
  const m = Math.min(w, h) * size;
  const face = portraitBox(w, h, size);
  const head = headCircle(face, HOME_HEAD);
  const plant = party ? [] : (room?.plant ?? []);
  const moon = moonHome(w, h, face, head, plant);
  const homes = defaults(w, h, m, party);
  const taken = [moonCapsules(moon)];
  const ring = clearOf("ring", homes.ring, plant, taken, { w, h, head, card: room?.card ?? null });
  taken.push(toyCapsules("ring", ring));
  const berry = clearOf("berry", homes.berry, plant, taken, { w, h, head, card: room?.card ?? null });
  return { moon, ring, berry };
}

function defaults(w: number, h: number, m: number, party: boolean): Record<"ring" | "berry", Home> {
  if (w < 640)
    return party
      ? { ring: { x: w * 0.72, y: h * 0.2, r: m * 0.075 }, berry: { x: w * 0.22, y: h * 0.33, r: m * 0.05 } }
      : { ring: { x: w * 0.93, y: h * 0.86, r: m * 0.06 }, berry: { x: w * 0.1, y: h * 0.77, r: m * 0.055 } };
  const card = cardSpan(w, h);
  return {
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

export const FRAMES: Record<PlanetId, number> = { moon: 3.4, ring: 4.6, berry: 4.2 };
export const MOON = { frame: FRAMES.moon, body: 0.8, orbit: 1.45, moonlet: 0.17, lean: 0.42, sway: [0.06, 0.04] } as const;
const MOON_SIZE = 0.056;
const MOON_RIM = 1.04;
const MOONLET_RIM = 1.125;
const OUTLINE = 3;
export const MOON_CLEAR = 8;
const TOP_RIGHT = 45;
const ANGLES = Array.from({ length: 181 }, (_, k) => k).sort((a, b) => Math.abs(a - TOP_RIGHT) - Math.abs(b - TOP_RIGHT));
const PHONE_CARD = { inset: 24, top: 75, above: 10 };
const CARD_TALL = 0.75;
const RING = { tilt: 0.39, span: 1.1, body: 1.25 };
const BERRY = 1.8;
const STEPS = 3;

export type { Box };

export type Capsule = [number, number, number, number, number];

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

export const moonCapsules = (home: Home): Capsule[] => {
  const s = moonShape(home);
  return [[s.x, s.y, s.x, s.y, s.body], [...s.orbit, s.moonlet]];
};

export function toyCapsules(id: PlanetId, home: Home): Capsule[] {
  if (id === "moon") return moonCapsules(home);
  const { x, y, r } = home;
  if (id === "berry") return [[x, y, x, y, BERRY * r + OUTLINE]];
  const dx = Math.cos(RING.tilt) * RING.span * r;
  const dy = Math.sin(RING.tilt) * RING.span * r;
  return [[x - dx, y - dy, x + dx, y + dy, RING.body * r + OUTLINE]];
}

export function headCircle(face: { left: number; top: number; width: number; height: number }, head: Head) {
  const r = (head.width * face.width) / 2;
  return { x: face.left + head.cx * face.width, y: face.top + head.top * face.height + r, r };
}

export function cardBox(w: number, h: number, face: { height: number }): Box {
  if (w < 640) return { left: PHONE_CARD.inset, right: w - PHONE_CARD.inset, top: PHONE_CARD.top, bottom: h - face.height - PHONE_CARD.above };
  return { ...cardSpan(w, h), top: (h * (1 - CARD_TALL)) / 2, bottom: (h * (1 + CARD_TALL)) / 2 };
}

const toSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const vx = bx - ax;
  const vy = by - ay;
  const len = vx * vx + vy * vy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len)) : 0;
  return Math.hypot(px - ax - t * vx, py - ay - t * vy);
};

const toBox = (x: number, y: number, b: Box) => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));

function crosses([ax, ay, bx, by]: Capsule, b: Box) {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  for (const [p, q] of [[-dx, ax - b.left], [dx, b.right - ax], [-dy, ay - b.top], [dy, b.bottom - ay]]) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

export function capsuleToBox(c: Capsule, b: Box) {
  const [ax, ay, bx, by, r] = c;
  if (crosses(c, b)) return -r;
  const corners = [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]];
  return Math.min(toBox(ax, ay, b), toBox(bx, by, b), ...corners.map(([x, y]) => toSegment(x, y, ax, ay, bx, by))) - r;
}

export function capsuleToCircle([ax, ay, bx, by, r]: Capsule, c: { x: number; y: number; r: number }) {
  return toSegment(c.x, c.y, ax, ay, bx, by) - c.r - r;
}

const side = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));

function capsuleToCapsule(a: Capsule, b: Capsule) {
  const [ax, ay, bx, by] = a;
  const [cx, cy, dx, dy] = b;
  const cut = side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0;
  if (cut) return -a[4] - b[4];
  const d = Math.min(toSegment(ax, ay, cx, cy, dx, dy), toSegment(bx, by, cx, cy, dx, dy), toSegment(cx, cy, ax, ay, bx, by), toSegment(dx, dy, ax, ay, bx, by));
  return d - a[4] - b[4];
}

export const clearance = (of: Capsule[], fn: (c: Capsule) => number) => Math.min(...of.map(fn));

export const screenClearance = (of: Capsule[], w: number, h: number) =>
  clearance(of, ([ax, ay, bx, by, r]) => Math.min(Math.min(ax, bx) - r, w - Math.max(ax, bx) - r, Math.min(ay, by) - r, h - Math.max(ay, by) - r));

function moonHome(w: number, h: number, face: ReturnType<typeof portraitBox>, skull: { x: number; y: number; r: number }, plant: Box[]): Home {
  const r = face.width * MOON_SIZE;
  const blocks = [cardBox(w, h, face), ...plant];
  const at = (deg: number) => {
    const ux = Math.cos((deg * Math.PI) / 180);
    const uy = -Math.sin((deg * Math.PI) / 180);
    const spot = (d: number) => ({ x: skull.x + ux * d, y: skull.y + uy * d, r });
    let lo = skull.r;
    let hi = skull.r + 8 * r + MOON_CLEAR;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (clearance(moonCapsules(spot(mid)), (c) => capsuleToCircle(c, skull)) < MOON_CLEAR) lo = mid;
      else hi = mid;
    }
    const home = spot(hi);
    const shape = moonCapsules(home);
    return { home, fit: Math.min(...blocks.map((b) => clearance(shape, (c) => capsuleToBox(c, b))), screenClearance(shape, w, h), MOON_CLEAR) };
  };
  return ANGLES.map(at).reduce((best, next) => (next.fit > best.fit ? next : best)).home;
}

interface Scene {
  w: number;
  h: number;
  head: { x: number; y: number; r: number };
  card: Box | null;
}

function clearOf(id: "ring" | "berry", home: Home, plant: Box[], taken: Capsule[][], scene: Scene): Home {
  const bumps = (shape: Capsule[]) =>
    Math.min(...plant.map((b) => clearance(shape, (c) => capsuleToBox(c, b))), ...taken.map((t) => Math.min(...shape.flatMap((c) => t.map((o) => capsuleToCapsule(c, o))))));
  const rest = (shape: Capsule[]) => [
    scene.card ? clearance(shape, (c) => capsuleToBox(c, scene.card!)) : Infinity,
    screenClearance(shape, scene.w, scene.h),
    clearance(shape, (c) => capsuleToCircle(c, scene.head)),
  ];
  const own = toyCapsules(id, home);
  if (bumps(own) >= MOON_CLEAR) return home;
  const need = rest(own).map((v) => Math.min(v, MOON_CLEAR));
  const fit = (at: Home) => {
    const shape = toyCapsules(id, at);
    return Math.min(0, bumps(shape) - MOON_CLEAR, ...rest(shape).map((v, k) => v - need[k]));
  };
  const step = Math.max(4, home.r / STEPS);
  const spots: Home[] = [];
  for (let y = home.y % step; y < scene.h; y += step) for (let x = home.x % step; x < scene.w; x += step) spots.push({ x, y, r: home.r });
  spots.sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y));
  let best = home;
  let most = -Infinity;
  for (const at of spots) {
    const f = fit(at);
    if (f > most) [best, most] = [at, f];
    if (most >= 0) break;
  }
  return best;
}

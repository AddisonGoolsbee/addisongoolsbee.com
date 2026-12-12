import { addScaled, angleBetween, cross, dot, mulberry32, normalize, rotateAround, scale, surfacePoint, type V3 } from "./vec";

export const RADIUS = 36;
export const GRAVITY = 4.2;

export interface Crater {
  dir: V3;
  size: number;
  depth: number;
  cosReach: number;
}

interface Flat {
  dir: V3;
  inner: number;
  outer: number;
  level: number;
}

const forward: V3 = [0, 0, -1];
const right: V3 = [1, 0, 0];
const heading = (degrees: number): V3 => {
  const a = (degrees * Math.PI) / 180;
  return [right[0] * Math.sin(a), 0, forward[2] * Math.cos(a)];
};

export const SPAWN: V3 = [0, 1, 0];
export const SPAWN_HEADING: V3 = forward;
export const CARD_DIR = normalize([0, 0.55, -1]);
export const CARD_DISTANCE = 320;
export const HATCH = surfacePoint(SPAWN, heading(36), 1.12);
export const PAD = surfacePoint(SPAWN, heading(-66), 8 / RADIUS);
export const HENGE: V3 = normalize([0.18, -0.55, 1]);
export const DIP = surfacePoint(SPAWN, heading(-28), 0.32);
export const DUST: V3 = normalize([-0.62, -0.68, -0.39]);
export const SLING = surfacePoint(SPAWN, heading(70), 8 / RADIUS);
export const POD_SITE = surfacePoint(SPAWN, heading(150), 0.5);
export type CardLayout = "wide" | "tall";
export const CARD_WIDTH: Record<CardLayout, number> = { wide: 190, tall: 150 };
export const CARD_HEIGHT: Record<CardLayout, number> = { wide: (190 * 960) / 1600, tall: (150 * 1500) / 1100 };
export const CARD_AXES = (() => {
  const z = scale(CARD_DIR, -1);
  const x = normalize(cross([0, 1, 0], z));
  return { x, y: cross(z, x), z };
})();
export const LOFT_REACH = 11.5;
export const ropeFoot = (layout: CardLayout) => normalize(addScaled(scale(CARD_DIR, CARD_DISTANCE), CARD_AXES.y, -(CARD_HEIGHT[layout] / 2 + LOFT_REACH)));
export const ROPE_FEET = [ropeFoot("wide"), ropeFoot("tall")];
export const FAR_SEAM = normalize([-0.2, -0.95, 0.15]);

export const HATCH_CRATER = 0.17;

const crater = (dir: V3, size: number, depth = 0.2): Crater => ({
  dir: normalize(dir),
  size,
  depth: depth * size * RADIUS,
  cosReach: Math.cos(size * 1.4),
});

const keepClear: { dir: V3; radius: number }[] = [
  { dir: SPAWN, radius: 0.2 },
  { dir: HATCH, radius: 0.32 },
  { dir: PAD, radius: 0.12 },
  { dir: HENGE, radius: 0.3 },
  { dir: DIP, radius: 0.16 },
  { dir: DUST, radius: 0.12 },
  { dir: SLING, radius: 0.1 },
];

const keepClearSites: { dir: V3; radius: number }[] = [
  { dir: POD_SITE, radius: 0.12 },
  ...ROPE_FEET.map((dir) => ({ dir, radius: 0.1 })),
  { dir: FAR_SEAM, radius: 0.1 },
];

function scatterCraters(): Crater[] {
  const random = mulberry32(0x6d00);
  const out: Crater[] = [
    crater(surfacePoint(SPAWN, heading(8), 0.62), 0.3, 0.17),
    crater(surfacePoint(SPAWN, heading(140), 0.55), 0.22),
    crater(surfacePoint(SPAWN, heading(-70), 0.75), 0.26, 0.15),
    crater(HATCH, HATCH_CRATER, 0.16),
    crater(surfacePoint(HENGE, heading(0), 0.75), 0.34, 0.14),
    crater(DUST, 0.07, 0.22),
  ];
  let tries = 0;
  while (out.length < 46 && tries++ < 4000) {
    const u = random() * 2 - 1;
    const t = random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dir: V3 = [s * Math.cos(t), u, s * Math.sin(t)];
    const size = 0.06 + random() ** 2.2 * 0.26;
    const blocked =
      keepClear.some((k) => angleBetween(k.dir, dir) < k.radius + size * 1.4) ||
      out.some((c) => angleBetween(c.dir, dir) < (c.size + size) * 0.8);
    if (blocked) continue;
    const depth = 0.16 + random() * 0.1;
    if (!keepClearSites.some((k) => angleBetween(k.dir, dir) < k.radius + size * 1.4)) out.push(crater(dir, size, depth));
  }
  return out;
}

export const CRATERS = scatterCraters();

const RIDGES: { normal: V3; height: number; width: number }[] = [
  { normal: normalize(rotateAround([1, 0, 0.2], [0, 0, 1], 0.5)), height: 1.3, width: 0.05 },
  { normal: normalize([0.3, 0.2, 1]), height: 0.9, width: 0.04 },
];

const lattice = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const smooth = (t: number) => t * t * (3 - 2 * t);

export function valueNoise(x: number, y: number, z: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const w = smooth(z - zi);
  const c = (dx: number, dy: number, dz: number) => lattice(xi + dx, yi + dy, zi + dz);
  const x00 = c(0, 0, 0) + (c(1, 0, 0) - c(0, 0, 0)) * u;
  const x10 = c(0, 1, 0) + (c(1, 1, 0) - c(0, 1, 0)) * u;
  const x01 = c(0, 0, 1) + (c(1, 0, 1) - c(0, 0, 1)) * u;
  const x11 = c(0, 1, 1) + (c(1, 1, 1) - c(0, 1, 1)) * u;
  const y0 = x00 + (x10 - x00) * v;
  const y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}

function rawHeight(dir: V3) {
  let h = (valueNoise(dir[0] * 5, dir[1] * 5, dir[2] * 5) - 0.5) * 0.9;
  h += (valueNoise(dir[0] * 13 + 7, dir[1] * 13, dir[2] * 13) - 0.5) * 0.35;
  for (const c of CRATERS) {
    const cos = dot(dir, c.dir);
    if (cos < c.cosReach) continue;
    const d = Math.acos(Math.min(1, cos)) / c.size;
    if (d < 1) h -= c.depth * (1 - d * d);
    else h += 0.28 * c.depth * Math.sin(((d - 1) / 0.4) * Math.PI);
  }
  for (const r of RIDGES) {
    const across = dot(dir, r.normal) / r.width;
    if (Math.abs(across) < 3) h += r.height * Math.exp(-across * across) * (0.45 + valueNoise(dir[0] * 4, dir[1] * 4 + 3, dir[2] * 4));
  }
  return h;
}

const flat = (dir: V3, inner: number, outer: number): Flat => ({ dir, inner, outer, level: rawHeight(dir) });

const FLATS: Flat[] = [
  flat(HATCH, 2.6 / RADIUS, 4.4 / RADIUS),
  flat(PAD, 2 / RADIUS, 3.6 / RADIUS),
  flat(HENGE, 6 / RADIUS, 9 / RADIUS),
  flat(SPAWN, 2 / RADIUS, 5 / RADIUS),
  flat(SLING, 1.8 / RADIUS, 3.4 / RADIUS),
];

export function surfaceRadius(dir: V3) {
  let h = rawHeight(dir);
  for (const f of FLATS) {
    const a = angleBetween(dir, f.dir);
    if (a >= f.outer) continue;
    const t = a <= f.inner ? 1 : smooth(1 - (a - f.inner) / (f.outer - f.inner));
    h += (f.level - h) * t;
  }
  return RADIUS + h;
}

export function isCraterFloor(dir: V3) {
  return CRATERS.some((c) => dot(dir, c.dir) > Math.cos(c.size * 0.85));
}

import { palette } from "../../../../palette";

const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function mix(a: string, b: string, t: number) {
  const x = parse(a);
  const y = parse(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

const LIGHT = Math.atan2(-0.8, -0.6);
const LEVELS = 9;
const shades = new Map<string, string[]>();

export function shadeRamp(color: string, trim: string) {
  const key = color + trim;
  let ramp = shades.get(key);
  if (!ramp) {
    ramp = Array.from({ length: LEVELS }, (_, i) => {
      const t = i / (LEVELS - 1);
      return t < 0.5 ? mix(mix(color, palette.ink, 0.55), color, t * 2) : mix(color, trim, (t - 0.5) * 0.9);
    });
    shades.set(key, ramp);
  }
  return ramp;
}

export const lit = (normal: number) => Math.round(((Math.cos(normal - LIGHT) + 1) / 2) * (LEVELS - 1));

export function facets(ctx: CanvasRenderingContext2D, pts: number[], rot: number, ramp: string[], cx = 0, cy = 0) {
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const ax = pts[i * 2];
    const ay = pts[i * 2 + 1];
    const bx = pts[((i + 1) % n) * 2];
    const by = pts[((i + 1) % n) * 2 + 1];
    const normal = Math.atan2((ay + by) / 2 - cy, (ax + bx) / 2 - cx) + rot;
    ctx.fillStyle = ramp[lit(normal)];
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.closePath();
    ctx.fill();
  }
}

export function poly(ctx: CanvasRenderingContext2D, pts: number[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

export const ring = (n: number, r: number, phase = 0) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = phase + (Math.floor(i / 2) / n) * Math.PI * 2;
    return i % 2 ? Math.sin(a) * r : Math.cos(a) * r;
  });

export function hash(x: number, y: number, s = 0) {
  let h = Math.imul(x * 374761393 + y * 668265263 + s * 2246822519, 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

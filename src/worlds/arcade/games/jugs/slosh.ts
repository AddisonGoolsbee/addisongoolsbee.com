import { clipHalfPlane, dot, jugOutline, polygonArea, polygonCentroid, rotate, type Poly, type Vec } from "./geometry";

export interface Slosh {
  tilt: number;
  rate: number;
}

export interface Water {
  poly: Poly;
  level: number;
  centroid: Vec;
  down: Vec;
}

export const INNER = jugOutline(2.5);
export const INNER_AREA = polygonArea(INNER);

const G = 9.81;
const WAVE_K = Math.PI / 0.27;
const DAMPING = 0.07;
const MAX_TILT = 1.1;

export const sloshTarget = (ax: number, ay: number) => Math.atan2(-ax, G - ay);

export const sloshFrequency = (fill: number) => Math.sqrt(G * WAVE_K * Math.tanh(WAVE_K * 0.42 * Math.max(fill, 0.02)));

export function stepSlosh(s: Slosh, target: number, dt: number, fill: number) {
  const w = sloshFrequency(fill);
  const goal = Math.max(-MAX_TILT, Math.min(MAX_TILT, target));
  s.rate += (-w * w * (s.tilt - goal) - 2 * DAMPING * w * s.rate) * dt;
  s.tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, s.tilt + s.rate * dt));
}

export const worldDown = (tilt: number): Vec => ({ x: Math.sin(tilt), y: Math.cos(tilt) });

export function water(fill: number, down: Vec): Water {
  if (fill <= 0) return { poly: [], level: Infinity, centroid: { x: 0, y: 0 }, down };
  if (fill >= 1) return { poly: INNER, level: -Infinity, centroid: polygonCentroid(INNER), down };
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of INNER) {
    const t = dot(p, down);
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  const target = fill * INNER_AREA;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (polygonArea(clipHalfPlane(INNER, down, mid)) > target) lo = mid;
    else hi = mid;
  }
  const level = (lo + hi) / 2;
  const poly = clipHalfPlane(INNER, down, level);
  return { poly, level, centroid: polygonCentroid(poly), down };
}

export const localWater = (fill: number, tilt: number, angle: number) => water(fill, rotate(worldDown(tilt), -angle));

export const waveAmplitude = (s: Slosh, target: number) => Math.min(7, Math.abs(s.tilt - target) * 14 + Math.abs(s.rate) * 1.6);

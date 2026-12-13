import * as h from "./lorentz";
import * as s from "./sphere";
import type { M3, P3 } from "./lorentz";

export interface Curve {
  sign: -1 | 1;
  boost(dx: number, dy: number, out?: M3): M3;
  invert(m: M3, out?: M3): M3;
  dot(a: ArrayLike<number>, b: ArrayLike<number>): number;
  distance(a: ArrayLike<number>, b: ArrayLike<number>): number;
  logPoint(p: ArrayLike<number>, out?: [number, number]): [number, number];
  kleinPoint(kx: number, ky: number, out?: P3): P3;
  renormalize(m: M3): M3;
  split(m: M3): { dx: number; dy: number; angle: number };
}

export const HYPERBOLIC: Curve = { sign: -1, boost: h.boost, invert: h.invert, dot: h.minkowski, distance: h.distance, logPoint: h.logPoint, kleinPoint: h.kleinPoint, renormalize: h.renormalize, split: h.split };

export const SPHERICAL: Curve = { sign: 1, boost: s.boost, invert: s.invert, dot: s.dot, distance: s.distance, logPoint: s.logPoint, kleinPoint: s.kleinPoint, renormalize: s.renormalize, split: s.split };

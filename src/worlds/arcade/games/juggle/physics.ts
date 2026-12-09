export const G = 9.8;
export const HAND_Y = 1;
export const CATCH_X = 0.46;
export const THROW_X = 0.2;
export const BALL_R = 0.1;
export const SCOOP = 0.09;

export type Hand = 0 | 1;

export interface Point {
  x: number;
  y: number;
}

export interface Arc {
  t0: number;
  x0: number;
  y0: number;
  vx: number;
  vy: number;
}

export const handX = (hand: Hand, at: "catch" | "throw") => (hand ? 1 : -1) * (at === "catch" ? CATCH_X : THROW_X);

export function arcBetween(t0: number, from: Point, to: Point, flight: number): Arc {
  return {
    t0,
    x0: from.x,
    y0: from.y,
    vx: (to.x - from.x) / flight,
    vy: (to.y - from.y) / flight + (G * flight) / 2,
  };
}

export function arcAt(arc: Arc, t: number): Point {
  const s = t - arc.t0;
  return { x: arc.x0 + arc.vx * s, y: arc.y0 + arc.vy * s - (G * s * s) / 2 };
}

export const arcVelocity = (arc: Arc, t: number): Point => ({ x: arc.vx, y: arc.vy - G * (t - arc.t0) });

export const apexHeight = (flight: number) => (G * flight * flight) / 8;

export function scoopAt(from: Point, to: Point, u: number): Point {
  const k = Math.min(1, Math.max(0, u));
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k - 0.13 * Math.sin(Math.PI * k) };
}

export interface Spring {
  x: number;
  v: number;
}

const STEP = 1 / 240;

export function stepSpring(s: Spring, target: number, stiffness: number, damping: number, dt: number) {
  let left = dt;
  while (left > 0) {
    const h = Math.min(STEP, left);
    s.v += (-stiffness * (s.x - target) - damping * s.v) * h;
    s.x += s.v * h;
    left -= h;
  }
  return s;
}

export const settled = (s: Spring, target: number, eps = 1e-3) => Math.abs(s.x - target) < eps && Math.abs(s.v) < eps * 10;

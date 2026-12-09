export interface Shaker {
  feed(t: number, x: number, y: number): boolean;
}

export function createShaker(reversals = 5, window = 1000, speed = 0.45): Shaker {
  let last: { t: number; x: number; y: number } | undefined;
  let sign = 0;
  let flips: number[] = [];
  let fired = false;
  return {
    feed(t, x, y) {
      if (!last) {
        last = { t, x, y };
        return false;
      }
      const dt = Math.max(t - last.t, 1);
      const vx = (x - last.x) / dt;
      const vy = (y - last.y) / dt;
      last = { t, x, y };
      const v = Math.abs(vx) >= Math.abs(vy) ? vx : vy;
      if (Math.abs(v) < speed) return false;
      const s = Math.sign(v);
      if (sign && s !== sign) flips.push(t);
      sign = s;
      flips = flips.filter((f) => t - f <= window);
      if (!fired && flips.length >= reversals) {
        fired = true;
        return true;
      }
      return false;
    },
  };
}

export interface Spring {
  x: number;
  v: number;
}

export function stepSpring(s: Spring, target: number, dt: number, stiffness = 260, damping = 13) {
  const a = -stiffness * (s.x - target) - damping * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
}

export const settled = (s: Spring, target: number) => Math.abs(s.x - target) < 0.05 && Math.abs(s.v) < 0.05;

export const rubber = (d: number, limit = 150) => d / (1 + Math.abs(d) / limit);

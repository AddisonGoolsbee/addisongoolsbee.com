import { PHYSICS } from "./walker";
import { addScaled, cross, damp, dot, length, normalize, scale, sub, tangent, type V3 } from "./vec";

export type Quat = [number, number, number, number];

export interface Body {
  pos: V3;
  vel: V3;
  spin: V3;
  rot: Quat;
  radius: number;
  asleep: boolean;
}

export const BODY = { restitution: 0.42, friction: 2.2, rollGrip: 6, sleepSpeed: 0.08, quietBounce: 0.5 };

export const createBody = (pos: V3, radius: number, rot: Quat = [0, 0, 0, 1]): Body => ({
  pos,
  vel: [0, 0, 0],
  spin: [0, 0, 0],
  rot,
  radius,
  asleep: true,
});

export function integrateRotation(q: Quat, w: V3, dt: number): Quat {
  const [x, y, z, s] = q;
  const hx = w[0] * dt * 0.5;
  const hy = w[1] * dt * 0.5;
  const hz = w[2] * dt * 0.5;
  const n: Quat = [
    x + hx * s + hy * z - hz * y,
    y + hy * s + hz * x - hx * z,
    z + hz * s + hx * y - hy * x,
    s - hx * x - hy * y - hz * z,
  ];
  const l = Math.hypot(n[0], n[1], n[2], n[3]);
  return [n[0] / l, n[1] / l, n[2] / l, n[3] / l];
}

export function stepBody(b: Body, dt: number, surface: (dir: V3) => number): number {
  if (b.asleep) return 0;
  const up0 = normalize(b.pos);
  b.vel = addScaled(b.vel, up0, -PHYSICS.gravity * dt);
  b.pos = addScaled(b.pos, b.vel, dt);
  b.rot = integrateRotation(b.rot, b.spin, dt);

  const up = normalize(b.pos);
  const floor = surface(up) + b.radius;
  let impact = 0;
  if (length(b.pos) <= floor) {
    b.pos = scale(up, floor);
    const vn = dot(b.vel, up);
    if (vn < 0) {
      impact = -vn;
      const e = impact < BODY.quietBounce ? 0 : BODY.restitution;
      b.vel = addScaled(b.vel, up, -vn * (1 + e));
    }
    const vt = tangent(b.vel, up);
    b.vel = addScaled(b.vel, vt, -damp(BODY.friction, dt));
    const rolling = scale(cross(up, tangent(b.vel, up)), 1 / b.radius);
    b.spin = addScaled(b.spin, sub(rolling, b.spin), damp(BODY.rollGrip, dt));
    if (length(b.vel) < BODY.sleepSpeed && length(b.spin) * b.radius < BODY.sleepSpeed) {
      b.vel = [0, 0, 0];
      b.spin = [0, 0, 0];
      b.asleep = true;
    }
  }
  return impact;
}

export function kick(b: Body, impulse: V3, twist: V3) {
  b.vel = addScaled(b.vel, impulse, 1);
  b.spin = addScaled(b.spin, twist, 1);
  b.asleep = false;
}

export function collideBodies(a: Body, b: Body) {
  const d = sub(b.pos, a.pos);
  const dist = length(d);
  const reach = a.radius + b.radius;
  if (dist >= reach || dist === 0) return 0;
  const n = scale(d, 1 / dist);
  const ma = a.radius ** 3;
  const mb = b.radius ** 3;
  const overlap = reach - dist;
  a.pos = addScaled(a.pos, n, (-overlap * mb) / (ma + mb));
  b.pos = addScaled(b.pos, n, (overlap * ma) / (ma + mb));
  const closing = dot(sub(a.vel, b.vel), n);
  if (closing <= 0) return 0;
  const j = (closing * (1 + BODY.restitution)) / (1 / ma + 1 / mb);
  a.vel = addScaled(a.vel, n, -j / ma);
  b.vel = addScaled(b.vel, n, j / mb);
  a.asleep = false;
  b.asleep = false;
  return closing;
}

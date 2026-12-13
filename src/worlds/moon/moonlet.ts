import { DIP, SPAWN, surfaceRadius } from "./terrain";
import { addScaled, cross, damp, headingTowards, normalize, rotateAround, scale, sub, type V3 } from "./vec";

export const MOONLET = { radius: 1.15, period: 40, linger: 0.9, high: 6.5, low: 1.7, width: 0.42, step: 3, start: -0.95, stiffness: 7, damping: 1.4 };

const along = rotateAround(headingTowards(DIP, SPAWN), DIP, 1.1);
const axis = normalize(cross(DIP, along));
export const MOONLET_SIDE = axis;

export interface Moonlet {
  phase: number;
  center: V3;
  velocity: V3;
  offset: V3;
  offsetVel: V3;
  spin: V3;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function dipWeight(phase: number) {
  const d = wrap(phase) / MOONLET.width;
  return Math.exp(-d * d);
}

export function orbitCenter(phase: number): V3 {
  const dir = rotateAround(DIP, axis, phase);
  const w = dipWeight(phase);
  const r = (surfaceRadius(dir) + MOONLET.high) * (1 - w) + (surfaceRadius(dir) + MOONLET.low) * w;
  return scale(dir, r);
}

export function createMoonlet(phase = MOONLET.start): Moonlet {
  return { phase, center: orbitCenter(phase), velocity: [0, 0, 0], offset: [0, 0, 0], offsetVel: [0, 0, 0], spin: [0.4, 0.9, 0.2] };
}

export function stepMoonlet(m: Moonlet, dt: number) {
  m.phase += ((Math.PI * 2) / MOONLET.period) * (1 - MOONLET.linger * dipWeight(m.phase)) * dt;
  const accel = addScaled(scale(m.offset, -MOONLET.stiffness), m.offsetVel, -MOONLET.damping);
  m.offsetVel = addScaled(m.offsetVel, accel, dt);
  m.offset = addScaled(m.offset, m.offsetVel, dt);
  const next = addScaled(orbitCenter(m.phase), m.offset, 1);
  const delta = sub(next, m.center);
  m.velocity = scale(delta, 1 / dt);
  m.center = next;
  m.spin = addScaled(m.spin, sub([0.4, 0.9, 0.2], m.spin), damp(0.6, dt));
  return delta;
}

export function knockMoonlet(m: Moonlet, impulse: V3) {
  m.offsetVel = addScaled(m.offsetVel, impulse, 1);
  m.spin = addScaled(m.spin, cross(normalize(m.center), impulse), 1.5);
}

export const SWING = { open: Math.PI / 2, stiffness: 30, damping: 5.5, shakeDecay: 3 };

export interface Door {
  open: boolean;
  angle: number;
  speed: number;
  shake: number;
  rattles: number;
}

export const createDoor = (open: boolean): Door => ({ open, angle: open ? SWING.open : 0, speed: 0, shake: 0, rattles: 0 });

export function stepDoor(d: Door, dt: number) {
  const target = d.open ? SWING.open : 0;
  d.speed += ((target - d.angle) * SWING.stiffness - d.speed * SWING.damping) * dt;
  d.angle += d.speed * dt;
  if (d.angle < 0) {
    d.angle = 0;
    d.speed = Math.abs(d.speed) * 0.3;
  }
  d.shake = Math.max(0, d.shake - dt * SWING.shakeDecay);
  return d.angle + (d.open ? 0 : 0.025 * d.shake * Math.sin(d.shake * 40));
}

export function rattle(d: Door) {
  if (d.open) return;
  d.shake = 1;
  d.rattles++;
}

export const passable = (d: Door) => d.open && d.angle > SWING.open * 0.6;

export const FAR_THROW = 28;
export const farEnough = (metres: number) => metres >= FAR_THROW;

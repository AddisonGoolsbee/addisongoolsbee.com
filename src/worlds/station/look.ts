export const EDGE = 0.12;
export const MOUSE_SENS = 0.0042;
export const TOUCH_SENS = 0.0065;
export const EDGE_RATE = 2.6;
export const KEY_RATE = 2.2;
export const PITCH_LIMIT = 1.25;

export function edgeRate(at: number, size: number) {
  const zone = size * EDGE;
  if (zone <= 0) return 0;
  if (at < zone) return -(((zone - at) / zone) ** 2) * EDGE_RATE;
  if (at > size - zone) return ((at - (size - zone)) / zone) ** 2 * EDGE_RATE;
  return 0;
}

export interface Spring {
  value: number;
  vel: number;
}

export function settle(s: Spring, target: number, dt: number, calm: boolean) {
  if (calm) {
    s.value = target;
    s.vel = 0;
    return;
  }
  const k = 260;
  const c = 2 * Math.sqrt(k) * 0.72;
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.vel += (k * (target - s.value) - c * s.vel) * h;
    s.value += s.vel * h;
  }
}

export interface LookState {
  yaw: Spring;
  pitch: Spring;
  targetYaw: number;
  targetPitch: number;
}

export const createLook = (yaw: number, pitch = 0): LookState => ({
  yaw: { value: yaw, vel: 0 },
  pitch: { value: pitch, vel: 0 },
  targetYaw: yaw,
  targetPitch: pitch,
});

export function turnLook(l: LookState, dYaw: number, dPitch: number, limit = PITCH_LIMIT) {
  l.targetYaw += dYaw;
  l.targetPitch = Math.max(-limit, Math.min(limit, l.targetPitch + dPitch));
}

export function stepLook(l: LookState, dt: number, calm: boolean) {
  settle(l.yaw, l.targetYaw, dt, calm);
  settle(l.pitch, l.targetPitch, dt, calm);
}

export function snapLook(l: LookState, yaw: number, pitch: number) {
  l.targetYaw = l.yaw.value = yaw;
  l.targetPitch = l.pitch.value = pitch;
  l.yaw.vel = l.pitch.vel = 0;
}

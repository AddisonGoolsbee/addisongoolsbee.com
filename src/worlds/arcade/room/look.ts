import { SPACING, stationAngle } from "./stations";

export const EDGE = 0.12;
export const EDGE_YAW_SPEED = 1.5;
export const EDGE_PITCH_SPEED = 0.5;
export const LOOK_GAIN = 0.4;
export const PITCH_MIN = -0.1;
export const PITCH_MAX = 0.16;

export function edgePush(at: number, size: number) {
  const zone = size * EDGE;
  if (at < zone) return -(1 - Math.max(0, at) / zone);
  if (at > size - zone) return 1 - Math.max(0, size - at) / zone;
  return 0;
}

export const yawLimit = (n: number) => stationAngle(n - 1, n) + SPACING * 0.3;

export const clampYaw = (yaw: number, n: number) => Math.min(yawLimit(n), Math.max(-yawLimit(n), yaw));

export const clampPitch = (pitch: number) => Math.min(PITCH_MAX, Math.max(PITCH_MIN, pitch));

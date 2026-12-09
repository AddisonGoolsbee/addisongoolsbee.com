import { TAU } from "./layout";

export const MIN_DIST = -0.45;
export const MAX_DIST = 0.84;
export const MAX_PITCH = 1.3;

export interface Rig {
  yaw: number;
  pitch: number;
  dist: number;
  distGoal: number;
  vYaw: number;
  vPitch: number;
  vDist: number;
  goal: { yaw: number; pitch: number } | null;
  bounce: boolean;
}

export interface Drive {
  yaw: number;
  pitch: number;
  dist: number;
}

export const createRig = (yaw = 0, pitch = 0, dist = 0): Rig => ({
  yaw,
  pitch,
  dist,
  distGoal: dist,
  vYaw: 0,
  vPitch: 0,
  vDist: 0,
  goal: null,
  bounce: true,
});

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export const shortestAngle = (from: number, to: number) => {
  const d = (((to - from) % TAU) + TAU) % TAU;
  return d > Math.PI ? d - TAU : d;
};

export const grabScale = (rig: Rig) => (1 - rig.dist) / Math.max(0.35, Math.cos(rig.pitch));

export function look(rig: Rig, dYaw: number, dPitch: number) {
  rig.goal = null;
  rig.yaw += dYaw;
  rig.pitch = clamp(rig.pitch + dPitch, -MAX_PITCH, MAX_PITCH);
}

export function fling(rig: Rig, vYaw: number, vPitch: number) {
  rig.vYaw = vYaw;
  rig.vPitch = vPitch;
}

export function zoom(rig: Rig, delta: number) {
  rig.distGoal = clamp(rig.distGoal + delta, MIN_DIST, MAX_DIST);
}

export function flyTo(rig: Rig, yaw: number, pitch: number, dist: number, bounce = true) {
  rig.goal = { yaw: rig.yaw + shortestAngle(rig.yaw, yaw), pitch: clamp(pitch, -MAX_PITCH, MAX_PITCH) };
  rig.distGoal = clamp(dist, MIN_DIST, MAX_DIST);
  rig.vYaw = rig.vPitch = 0;
  rig.bounce = bounce;
}

const FRICTION = 3.2;
const DRIVE = 2.4;
const STIFF = 26;

function spring(x: number, v: number, goal: number, dt: number, ratio: number): [number, number] {
  const damping = 2 * ratio * Math.sqrt(STIFF);
  v += ((goal - x) * STIFF - v * damping) * dt;
  return [x + v * dt, v];
}

export function stepRig(rig: Rig, drive: Drive, dt: number) {
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  const ratio = rig.bounce ? 0.62 : 1;
  for (let i = 0; i < steps; i++) {
    if (drive.yaw || drive.pitch) rig.goal = null;
    if (rig.goal) {
      [rig.yaw, rig.vYaw] = spring(rig.yaw, rig.vYaw, rig.goal.yaw, h, ratio);
      [rig.pitch, rig.vPitch] = spring(rig.pitch, rig.vPitch, rig.goal.pitch, h, ratio);
    } else {
      const scale = grabScale(rig);
      rig.vYaw += drive.yaw * DRIVE * scale * h;
      rig.vPitch += drive.pitch * DRIVE * (1 - rig.dist) * h;
      const decay = Math.exp(-FRICTION * h);
      rig.vYaw *= decay;
      rig.vPitch *= decay;
      rig.yaw += rig.vYaw * h;
      rig.pitch += rig.vPitch * h;
    }
    if (rig.pitch > MAX_PITCH || rig.pitch < -MAX_PITCH) {
      rig.pitch = clamp(rig.pitch, -MAX_PITCH, MAX_PITCH);
      rig.vPitch = 0;
    }
    if (drive.dist) rig.distGoal = clamp(rig.distGoal + drive.dist * 0.9 * h, MIN_DIST, MAX_DIST);
    [rig.dist, rig.vDist] = spring(rig.dist, rig.vDist, rig.distGoal, h, rig.goal ? ratio : 1);
    rig.dist = clamp(rig.dist, MIN_DIST - 0.05, MAX_DIST + 0.03);
  }
  rig.yaw = ((rig.yaw % TAU) + TAU) % TAU;
  if (rig.goal) {
    const back = rig.goal.yaw - rig.yaw;
    rig.goal.yaw = rig.yaw + shortestAngle(0, back);
  }
}

import { lonOf, TAU } from "./layout";

export const MIN_DIST = -0.45;
export const ENTRY_DIST = -0.97;
export const MAX_DIST = 0.66;
export const MAX_PITCH = 1.1;
export const OVERVIEW = { yaw: lonOf(0.6), pitch: 0.05, dist: MIN_DIST * 0.9 };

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

export function turn(rig: Rig, dYaw: number, dPitch: number) {
  rig.goal = null;
  rig.vYaw = rig.vPitch = 0;
  rig.yaw += dYaw;
  rig.pitch = clamp(rig.pitch + dPitch, -MAX_PITCH, MAX_PITCH);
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

const STIFF = 26;

function spring(x: number, v: number, goal: number, dt: number, ratio: number): [number, number] {
  const damping = 2 * ratio * Math.sqrt(STIFF);
  v += ((goal - x) * STIFF - v * damping) * dt;
  return [x + v * dt, v];
}

export function stepRig(rig: Rig, dt: number) {
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  const ratio = rig.bounce ? 0.62 : 1;
  for (let i = 0; i < steps; i++) {
    if (rig.goal) {
      [rig.yaw, rig.vYaw] = spring(rig.yaw, rig.vYaw, rig.goal.yaw, h, ratio);
      [rig.pitch, rig.vPitch] = spring(rig.pitch, rig.vPitch, rig.goal.pitch, h, ratio);
      if (rig.pitch > MAX_PITCH || rig.pitch < -MAX_PITCH) {
        rig.pitch = clamp(rig.pitch, -MAX_PITCH, MAX_PITCH);
        rig.vPitch = 0;
      }
    }
    [rig.dist, rig.vDist] = spring(rig.dist, rig.vDist, rig.distGoal, h, rig.goal ? ratio : 1);
    rig.dist = clamp(rig.dist, ENTRY_DIST, MAX_DIST + 0.03);
  }
  rig.yaw = ((rig.yaw % TAU) + TAU) % TAU;
  if (rig.goal) {
    const back = rig.goal.yaw - rig.yaw;
    rig.goal.yaw = rig.yaw + shortestAngle(0, back);
  }
}

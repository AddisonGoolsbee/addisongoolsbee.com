import { STAGE } from "../../engine/physics2d/layers";

export const GRIP = { hz: 4.2, damping: 0.55, cap: 2.2 * 19 * STAGE.gravity, top: 1800 };

const omega = 2 * Math.PI * GRIP.hz;
const stiff = omega * omega;
const drag = 2 * GRIP.damping * omega;

export function gripForce(mass: number, dx: number, dy: number, vx: number, vy: number) {
  const fx = mass * (stiff * dx - drag * vx);
  const fy = mass * (stiff * dy - drag * vy);
  const f = Math.hypot(fx, fy);
  const k = f > GRIP.cap ? GRIP.cap / f : 1;
  return { x: fx * k, y: fy * k };
}

export function capSpeed(vx: number, vy: number) {
  const s = Math.hypot(vx, vy);
  const k = s > GRIP.top ? GRIP.top / s : 1;
  return { x: vx * k, y: vy * k };
}

export function nudge(key: string, mass: number) {
  const push = Math.min(600, 2300 / mass);
  if (key === "ArrowLeft") return { x: -push, y: -push * 0.15, high: true };
  if (key === "ArrowRight") return { x: push, y: -push * 0.15, high: true };
  if (key === "ArrowUp") return { x: 0, y: -push * 1.4, high: false };
  return null;
}

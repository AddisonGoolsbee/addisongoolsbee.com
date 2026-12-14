import { Vector3 } from "three";
import type { Spot } from "./types";

export interface PoleFrame {
  center: Vector3;
  radius: number;
  axis: Vector3;
  ex: Vector3;
  ey: Vector3;
  dir(polar: number, az: number): Vector3;
  spot(polar: number, az: number, h?: number): Spot;
  point(polar: number, az: number, h?: number): Vector3;
}

export function poleFrame(center: Vector3, radius: number, axis: Vector3, ref: Vector3): PoleFrame {
  const a = axis.clone().normalize();
  const ex = ref.clone().projectOnPlane(a).normalize();
  const ey = a.clone().cross(ex).normalize();
  const dir = (polar: number, az: number) =>
    a
      .clone()
      .multiplyScalar(Math.cos(polar))
      .addScaledVector(ex, Math.sin(polar) * Math.cos(az))
      .addScaledVector(ey, Math.sin(polar) * Math.sin(az))
      .normalize();
  const point = (polar: number, az: number, h = 0) => center.clone().addScaledVector(dir(polar, az), radius + h);
  return {
    center,
    radius,
    axis: a,
    ex,
    ey,
    dir,
    point,
    spot: (polar, az, h = 0) => {
      const up = dir(polar, az);
      return { at: center.clone().addScaledVector(up, radius + h), up };
    },
  };
}

export const polarOf = (f: PoleFrame, d: Vector3) => {
  const n = d.clone().normalize();
  return { polar: Math.acos(Math.max(-1, Math.min(1, n.dot(f.axis)))), az: Math.atan2(n.dot(f.ey), n.dot(f.ex)) };
};

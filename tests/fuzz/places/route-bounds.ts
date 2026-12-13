import type { Vector3 } from "three";

const box = (x: number, y0: number, y1: number, z: number) => (p: Vector3) => Math.abs(p.x) < x && p.y > y0 && p.y < y1 && Math.abs(p.z) < z;

export const ROUTE_BOUNDS: Record<string, (feet: Vector3) => boolean> = {
  lost: box(120, -30, 80, 200),
  lab: box(60, -45, 30, 60),
  desk: box(60, -10, 40, 60),
  inside: box(40, -20, 40, 40),
  lighthouse: box(300, -46, 200, 300),
  ringline: (p) => p.length() < 400,
  "drive-in": box(300, -40, 150, 300),
  arcade: box(40, -10, 30, 40),
};

export const insideRoute = (feet: Vector3, place: string) => {
  const b = ROUTE_BOUNDS[place];
  if (!b) throw new Error(`no bounds declared for ${place}`);
  return b(feet);
};

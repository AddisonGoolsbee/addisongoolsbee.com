import type { V3 } from "./layout";

export const FACES = ["-y", "+y", "-x", "+x", "-z", "+z"] as const;
export type Face = (typeof FACES)[number];

export const DOWN: Record<Face, V3> = {
  "-y": [0, -1, 0],
  "+y": [0, 1, 0],
  "-x": [-1, 0, 0],
  "+x": [1, 0, 0],
  "-z": [0, 0, -1],
  "+z": [0, 0, 1],
};

export const FACE_NAME: Record<Face, string> = {
  "-y": "the floor",
  "+y": "the ceiling",
  "-x": "the far wall",
  "+x": "the door wall",
  "-z": "the left wall",
  "+z": "the right wall",
};

export const up = (f: Face): V3 => {
  const d = DOWN[f];
  return [-d[0], -d[1], -d[2]];
};

export const exitOpen = (floor: Face | null) => floor === null || floor === "-y";

export interface Tour {
  visited: Face[];
}

export function visit(t: Tour, f: Face): boolean {
  if (t.visited.includes(f)) return false;
  t.visited.push(f);
  return t.visited.length === FACES.length;
}

export function faceOnPlate(point: V3, center: V3, half: number, plate: number): Face | null {
  const local = [point[0] - center[0], point[1] - center[1], point[2] - center[2]];
  const axis = [0, 1, 2].reduce((best, i) => (Math.abs(local[i]) > Math.abs(local[best]) ? i : best), 0);
  if (Math.abs(local[axis]) < half - 0.35) return null;
  const others = [0, 1, 2].filter((i) => i !== axis);
  if (others.some((i) => Math.abs(local[i]) > plate)) return null;
  return `${local[axis] > 0 ? "+" : "-"}${"xyz"[axis]}` as Face;
}

import type { Vector3 } from "three";
import { ROOMS, inside } from "../../../src/worlds/station/layout";

export function insideStation(feet: Vector3) {
  const p: [number, number, number] = [feet.x, feet.y, feet.z];
  return Object.values(ROOMS).some((boxes) => boxes.some((b) => inside(b, p, 0.6))) || (Math.abs(feet.x) < 40 && Math.abs(feet.y) < 40 && Math.abs(feet.z) < 60);
}

import type { Vector3 } from "three";

export const insideGalaxy = (feet: Vector3) => feet.length() < 600;

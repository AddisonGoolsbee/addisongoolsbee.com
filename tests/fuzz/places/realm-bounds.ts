import type { Vector3 } from "three";
import { insideMoon } from "./moon";
import { insideVault } from "./vault";
import { insideGalaxy } from "./galaxy";
import { insideStation } from "./station";

export const BOUNDS: Record<string, (feet: Vector3) => boolean> = {
  moon: insideMoon,
  vault: insideVault,
  galaxy: insideGalaxy,
  station: insideStation,
};

export const insideRealm = (feet: Vector3, place: string) => {
  const b = BOUNDS[place];
  if (!b) throw new Error(`no bounds declared for ${place}`);
  return b(feet);
};

import type { Vector3 } from "three";
import { ANTE, ARCHIVE, SHAFT } from "../../../src/worlds/vault/layout";

export function insideVault(feet: Vector3) {
  if (feet.y < -1.5 || feet.y > SHAFT.hatch + 1) return false;
  if (Math.hypot(feet.x, feet.z) < SHAFT.r + 0.4) return true;
  if (feet.y > ARCHIVE.ceiling + 0.5) return false;
  return Math.hypot(feet.x, feet.z) < ANTE.r + 0.6 || Math.hypot(feet.x - ARCHIVE.x, feet.z - ARCHIVE.z) < ARCHIVE.rock + 0.6 || (Math.abs(feet.x) < 3 && feet.z < 0 && feet.z > ARCHIVE.z);
}

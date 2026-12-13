import { Box3, Quaternion, Vector3 } from "three";
import { uniform } from "../../../engine/physics3d";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";
import { CUBE } from "../layout";

const G = 9.8;
const Y = new Vector3(0, 1, 0);
const HUB = new Vector3(0, 0, -20);
const SIDE = (225 * Math.PI) / 180;
const OUT = new Vector3(Math.cos(SIDE), 0, Math.sin(SIDE));
const ALONG = new Vector3(-Math.sin(SIDE), 0, Math.cos(SIDE));
const hubAt = (radial: number, along: number, y: number) => HUB.clone().addScaledVector(OUT, radial).addScaledVector(ALONG, along).setY(y);

export const SHELF = { radial0: 5.1, radial1: 6, w: 1.6, top: 2.72, thick: 0.14, rail: 0.3 };
export const SHELF_AT = hubAt((SHELF.radial0 + SHELF.radial1) / 2, 0, SHELF.top);
export const DEAD = { at: hubAt(4.95, 1.75, 0), half: 0.6, top: 4.6 };
export const LEDGE = { x0: CUBE.min[0], x1: CUBE.min[0] + 1.5, z0: -21, z1: -19, top: 5.9, thick: 0.2 };

function dead(k: Kit) {
  const { at, half, top } = DEAD;
  const field = uniform(new Vector3(0, G, 0), new Box3(new Vector3(at.x - half, -1, at.z - half), new Vector3(at.x + half, top, at.z + half)), 0.05);
  k.world.fields = [...k.world.fields, field];
  k.step(() => {
    if (!k.world.fields.includes(field)) k.world.fields = [...k.world.fields, field];
  });
  k.solid([half * 2, 0.02, half * 2], at.clone().setY(0.011), "#262b3f", { collide: false, outline: false });
  for (const dx of [-0.36, 0, 0.36]) k.solid([0.06, 0.03, half * 1.7], at.clone().add(new Vector3(dx, 0.02, 0)), "#4b5270", { collide: false, outline: false });
  const yaw = new Quaternion().setFromAxisAngle(Y, Math.atan2(OUT.x, OUT.z));
  const { radial0, radial1, w, top: shelf, thick } = SHELF;
  k.solid([w, thick, radial1 - radial0], hubAt((radial0 + radial1) / 2, 0, shelf - thick / 2), "#7d869e", { q: yaw });
  const rail = SHELF.rail;
  k.solid([w, rail, 0.06], hubAt(radial0 + 0.03, 0, shelf + rail / 2), "#ffcf3f", { q: yaw });
  for (const s of [-1, 1]) k.solid([0.06, rail, radial1 - radial0], hubAt((radial0 + radial1) / 2, s * (w / 2 - 0.03), shelf + rail / 2), "#ffcf3f", { q: yaw });
  for (const s of [-1, 1]) k.solid([0.06, 0.7, 0.06], hubAt(radial0 + 0.3, s * (w / 2 - 0.1), shelf - thick - 0.35).addScaledVector(OUT, 0.2), "#4b5270", { q: yaw, collide: false, outline: false });
  k.spot("station-shelf", { center: SHELF_AT.clone().setY(shelf + 0.45), size: new Vector3(1.3, 0.9, 1.3) }, hubAt(5.55, -0.35, shelf + 0.35));
}

function ledge(k: Kit) {
  const { x0, x1, z0, z1, top, thick } = LEDGE;
  k.solid([x1 - x0, thick, z1 - z0], new Vector3((x0 + x1) / 2, top - thick / 2, (z0 + z1) / 2), "#9d8ad1");
  k.solid([0.05, 0.06, z1 - z0 + 0.04], new Vector3(x1 - 0.03, top - 0.03, (z0 + z1) / 2), "#ffcf3f", { collide: false, outline: false });
  k.spot("station-ledge", { center: new Vector3((x0 + 0.25 + x1 - 0.1) / 2, top + 0.4, (z0 + z1) / 2), size: new Vector3(x1 - x0 - 0.35, 0.96, z1 - z0 - 0.2) }, new Vector3(x0 + 0.5, top + 0.35, z0 + 0.5));
}

export function mountHidden(host: Host) {
  return mountSpots(host, dead, ledge);
}
